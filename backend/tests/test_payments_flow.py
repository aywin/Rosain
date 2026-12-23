"""Paiement des formules : SasPay est remplacé par un faux, Firestore est réel."""
import hashlib
import hmac
import json
import sys
import time
from datetime import datetime, timedelta, timezone

import pytest

from manager.quota_manager import effective_plan


class FakeSasPay:
    def __init__(self):
        self.sessions = {}
        self.calls = []
        self.verify = {}

    def __call__(self, method, path, body=None):
        self.calls.append((method, path))
        if method == "POST" and path == "/checkout-sessions/":
            sid = f"sess-{len(self.sessions) + 1}"
            self.sessions[sid] = {"status": "PENDING", "body": body}
            return {"id": sid, "checkout_url": f"https://sandbox-checkout.example/{sid}", "status": "PENDING"}
        if path.startswith("/checkout-sessions/") and path.endswith("/status/"):
            sid = path.split("/")[2]
            s = self.sessions.get(sid, {"status": "PENDING"})
            out = {"id": sid, "status": s["status"]}
            if s["status"] == "PAID":
                out.update(transaction_id=f"tx-{sid}", transaction_status="SUCCESS")
            return out
        if path.startswith("/payments/") and path.endswith("/verify/"):
            tx = path.split("/")[2]
            return self.verify.get(tx, {"status": "SUCCESS", "requested_amount": "2500.00", "currency": "XOF"})
        raise AssertionError(f"appel inattendu {method} {path}")


@pytest.fixture
def setup(env, monkeypatch):
    mod = sys.modules["payments.router"]
    monkeypatch.setattr(mod, "verify_token", sys.modules["org.router"].verify_token)
    fake = FakeSasPay()
    monkeypatch.setattr(mod, "saspay", fake)
    # Prix de test : on ne touche pas à plan_configs (données de production).
    real_offer = mod._plan_offer
    monkeypatch.setattr(mod, "_plan_offer", lambda plan: {"plan": plan, "price": 2500, "days": 30} if plan in mod.PLAN_LABELS else real_offer(plan))
    student = env.user("eleve")
    yield mod, fake, student
    db = env.firestore
    for d in db.collection("payments").where("uid", "==", student).stream():
        d.reference.delete()
    db.collection("quotas").document(student).delete()


def test_checkout_then_payment_activates_plan_once(env, setup):
    mod, fake, student = setup
    c = env.client
    r = c.post("/payments/checkout", json={"plan": "eleve"}, headers=env.h(student))
    assert r.status_code == 200, r.text
    pid, url = r.json()["payment_id"], r.json()["checkout_url"]
    assert url.startswith("https://sandbox-checkout.example/")
    body = fake.sessions["sess-1"]["body"]
    assert body["amount"] == "2500.00" and body["currency"] == "XOF"
    assert body["return_url"].endswith(f"/paiement?ref={pid}")

    # Double clic : la même session est réutilisée.
    r2 = c.post("/payments/checkout", json={"plan": "eleve"}, headers=env.h(student))
    assert r2.json()["payment_id"] == pid and len(fake.sessions) == 1

    # Pas encore payé.
    assert c.get(f"/payments/{pid}", headers=env.h(student)).json()["status"] == "PENDING"

    fake.sessions["sess-1"]["status"] = "PAID"
    s = c.get(f"/payments/{pid}", headers=env.h(student)).json()
    assert s["status"] == "PAID" and s["plan"] == "eleve" and s["plan_until"]
    q = env.firestore.collection("quotas").document(student).get().to_dict()
    assert q["plan"] == "eleve" and effective_plan(q) == "eleve"
    first_until = q["plan_until"]
    assert timedelta(days=29) < first_until - datetime.now(timezone.utc) <= timedelta(days=30)
    u = env.firestore.collection("users").document(student).get().to_dict()
    assert u["plan"] == "eleve" and u["statut_paiement"] is True

    # Relire le statut ne prolonge pas une deuxième fois.
    c.get(f"/payments/{pid}", headers=env.h(student))
    assert env.firestore.collection("quotas").document(student).get().to_dict()["plan_until"] == first_until

    # Un second achat prolonge à partir de l'échéance en cours.
    pid2 = c.post("/payments/checkout", json={"plan": "eleve"}, headers=env.h(student)).json()["payment_id"]
    assert pid2 != pid
    fake.sessions["sess-2"]["status"] = "PAID"
    c.get(f"/payments/{pid2}", headers=env.h(student))
    until2 = env.firestore.collection("quotas").document(student).get().to_dict()["plan_until"]
    assert timedelta(days=29, hours=23) < until2 - first_until <= timedelta(days=30)

    mine = c.get("/payments/mine", headers=env.h(student)).json()["payments"]
    assert {p["id"] for p in mine} == {pid, pid2}


def test_amount_mismatch_is_not_activated(env, setup):
    mod, fake, student = setup
    pid = env.client.post("/payments/checkout", json={"plan": "famille"}, headers=env.h(student)).json()["payment_id"]
    fake.sessions["sess-1"]["status"] = "PAID"
    fake.verify["tx-sess-1"] = {"status": "SUCCESS", "requested_amount": "100.00", "currency": "XOF"}
    s = env.client.get(f"/payments/{pid}", headers=env.h(student)).json()
    assert s["status"] == "REVIEW"
    assert not env.firestore.collection("quotas").document(student).get().exists


def test_expired_session_fails_and_other_users_cannot_see_payment(env, setup):
    mod, fake, student = setup
    other = env.user("eleve")
    pid = env.client.post("/payments/checkout", json={"plan": "eleve"}, headers=env.h(student)).json()["payment_id"]
    assert env.client.get(f"/payments/{pid}", headers=env.h(other)).status_code == 404
    fake.sessions["sess-1"]["status"] = "EXPIRED"
    assert env.client.get(f"/payments/{pid}", headers=env.h(student)).json()["status"] == "FAILED"


def test_unknown_plan_and_anonymous_are_refused(env, setup):
    mod, fake, student = setup
    assert env.client.post("/payments/checkout", json={"plan": "gratuit"}, headers=env.h(student)).status_code == 400
    assert env.client.post("/payments/checkout", json={"plan": "eleve"}).status_code == 401
    assert fake.calls == []


def test_unpriced_plan_is_not_for_sale(env):
    mod = sys.modules["payments.router"]
    from fastapi import HTTPException
    with pytest.raises(HTTPException) as e:
        mod._plan_offer("vip")
    assert e.value.status_code == 400


def test_webhook_signature_and_recheck(env, setup, monkeypatch):
    mod, fake, student = setup
    secret = "whsec_test"
    monkeypatch.setenv("SASPAY_WEBHOOK_SECRET", secret)
    pid = env.client.post("/payments/checkout", json={"plan": "eleve"}, headers=env.h(student)).json()["payment_id"]
    fake.sessions["sess-1"]["status"] = "PAID"
    raw = json.dumps({"event": "transaction.success", "data": {"id": "whatever", "status": "SUCCESS"}}).encode()

    def headers(ts, body=raw, key=secret):
        sig = hmac.new(key.encode(), f"{ts}.".encode() + body, hashlib.sha256).hexdigest()
        return {"X-Webhook-Signature": sig, "X-Webhook-Timestamp": str(ts), "Content-Type": "application/json"}

    now = int(time.time())
    ping = env.client.post("/payments/webhook", content=b"{}", headers={"Content-Type": "application/json"})
    assert ping.status_code == 200 and ping.json().get("ignored") is True
    assert env.client.get("/payments/webhook").status_code == 200
    assert env.client.post("/payments/webhook", content=raw, headers=headers(now, key="mauvais")).status_code == 401
    assert env.client.post("/payments/webhook", content=raw, headers=headers(now - 600)).status_code == 401
    r = env.client.post("/payments/webhook", content=raw, headers=headers(now))
    assert r.status_code == 200 and r.json()["updated"] >= 1
    assert env.firestore.collection("payments").document(pid).get().to_dict()["status"] == "PAID"


def test_expired_plan_falls_back_to_free():
    past = datetime.now(timezone.utc) - timedelta(minutes=1)
    future = datetime.now(timezone.utc) + timedelta(days=3)
    assert effective_plan({"plan": "eleve", "plan_until": past}) == "gratuit"
    assert effective_plan({"plan": "eleve", "plan_until": future}) == "eleve"
    assert effective_plan({"plan": "famille"}) == "famille"
