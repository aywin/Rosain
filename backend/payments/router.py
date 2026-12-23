"""Paiement des formules (Élève, Famille) via le checkout hébergé SasPay.

Parcours :
  1. POST /payments/checkout {plan} : le prix est lu côté serveur dans `plan_configs/{plan}`
     (`price_xof`, `duration_days`), une ligne `payments/{id}` est créée, puis une session de
     checkout SasPay ; on renvoie son `checkout_url` et le navigateur y est redirigé.
  2. SasPay renvoie le client sur /paiement?ref={id} ; la page interroge GET /payments/{id}.
  3. GET /payments/{id} et le webhook ne font jamais confiance à ce qu'on leur dit : ils
     redemandent l'état à SasPay (statut de session puis vérification de la transaction,
     montant et devise compris) avant d'activer la formule, une seule fois (transaction).

La clé API reste côté serveur (SASPAY_API_KEY). L'environnement est choisi par l'URL de base :
SASPAY_BASE_URL, sinon sandbox pour une clé sk_test_ et production pour une clé sk_live_.
"""
import asyncio
import hashlib
import hmac
import json
import os
import time
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

import httpx
from fastapi import APIRouter, Header, HTTPException, Request
from google.cloud import firestore
from google.cloud.firestore_v1.base_query import FieldFilter
from pydantic import BaseModel

from manager.auth_guard import verify_token
from manager.quota_manager import _get_plan_limits_sync, db

router = APIRouter(prefix="/payments", tags=["Paiements"])

SANDBOX_URL = "https://sandbox-api.saspay.me/api/v1"
LIVE_URL = "https://api.saspay.me/api/v1"
SITE_URL = os.getenv("SITE_URL", "https://www.rosaine-academy.org").rstrip("/")
CURRENCY = "XOF"
WEBHOOK_TOLERANCE_S = 300
REUSE_PENDING_FOR = timedelta(minutes=30)   # un double clic ne crée pas deux sessions
PLAN_LABELS = {"eleve": "Élève", "famille": "Famille"}


def _api_key() -> str:
    return (os.getenv("SASPAY_API_KEY") or "").strip()


def _base_url() -> str:
    explicit = (os.getenv("SASPAY_BASE_URL") or "").strip().rstrip("/")
    if explicit:
        return explicit
    return LIVE_URL if _api_key().startswith("sk_live_") else SANDBOX_URL


def _now() -> datetime:
    return datetime.now(timezone.utc)


class PaymentUnavailable(Exception):
    """SasPay injoignable, clé refusée ou réponse inattendue."""


def saspay(method: str, path: str, body: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Appel à l'API SasPay ; renvoie `data` de l'enveloppe. Remplacé par un faux dans les tests."""
    key = _api_key()
    if not key:
        raise PaymentUnavailable("SASPAY_API_KEY absente")
    try:
        res = httpx.request(method, f"{_base_url()}{path}", json=body, timeout=30,
                            headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"})
    except httpx.HTTPError as e:
        raise PaymentUnavailable(f"réseau: {type(e).__name__}") from e
    try:
        payload = res.json()
    except ValueError:
        payload = {}
    if res.status_code >= 400 or payload.get("success") is False:
        err = payload.get("error") if isinstance(payload, dict) else None
        raise PaymentUnavailable(f"HTTP {res.status_code}: {json.dumps(err, ensure_ascii=False)[:300]}")
    return payload.get("data", payload) if isinstance(payload, dict) else {}


# ── Formules achetables ──────────────────────────────────────────────────────
def _plan_offer(plan: str) -> Dict[str, Any]:
    if plan not in PLAN_LABELS:
        raise HTTPException(status_code=400, detail="Formule inconnue")
    snap = db.collection("plan_configs").document(plan).get()
    data = (snap.to_dict() or {}) if snap.exists else {}
    try:
        price = int(data.get("price_xof") or 0)
        days = int(data.get("duration_days") or 30)
    except (TypeError, ValueError):
        price, days = 0, 30
    if price <= 0 or days <= 0:
        raise HTTPException(status_code=400, detail="Cette formule n'est pas encore en vente")
    return {"plan": plan, "price": price, "days": days}


# ── 1. Création du paiement ──────────────────────────────────────────────────
class CheckoutBody(BaseModel):
    plan: str


def _checkout_sync(uid: str, plan: str) -> Dict[str, Any]:
    offer = _plan_offer(plan)
    user = (db.collection("users").document(uid).get().to_dict() or {})
    email = (user.get("email") or "").strip()
    if not email:
        raise HTTPException(status_code=400, detail="Ajoutez une adresse email à votre profil avant de payer")
    name = f"{user.get('prenom', '')} {user.get('nom', '')}".strip() or email

    # Session récente encore ouverte pour la même formule et le même prix : on la réutilise.
    recent = (db.collection("payments").where(filter=FieldFilter("uid", "==", uid))
              .where(filter=FieldFilter("status", "==", "PENDING")).stream())
    for d in recent:
        p = d.to_dict() or {}
        created = p.get("created_at")
        if (p.get("plan") == plan and p.get("amount") == offer["price"] and p.get("checkout_url")
                and isinstance(created, datetime) and _now() - created < REUSE_PENDING_FOR):
            return {"payment_id": d.id, "checkout_url": p["checkout_url"]}

    ref = db.collection("payments").document()
    ref.set({
        "uid": uid, "plan": plan, "amount": offer["price"], "currency": CURRENCY,
        "duration_days": offer["days"], "status": "CREATED", "created_at": _now(),
        "environment": "live" if _base_url() == LIVE_URL else "sandbox",
    })
    try:
        session = saspay("POST", "/checkout-sessions/", {
            "amount": f"{offer['price']}.00",
            "currency": CURRENCY,
            "description": f"Rosaine Academy - formule {PLAN_LABELS[plan]} ({offer['days']} jours)",
            "customer_email": email,
            "customer_name": name[:100],
            "return_url": f"{SITE_URL}/paiement?ref={ref.id}",
            "metadata": {"payment_id": ref.id, "plan": plan},
        })
    except PaymentUnavailable as e:
        print(f"❌ SasPay checkout: {e}")
        ref.update({"status": "INIT_FAILED", "error": str(e)[:300]})
        raise HTTPException(status_code=502, detail="Le service de paiement est momentanément indisponible. Réessayez dans quelques minutes.")
    url, session_id = session.get("checkout_url"), session.get("id")
    if not url or not session_id:
        ref.update({"status": "INIT_FAILED", "error": "réponse sans checkout_url"})
        raise HTTPException(status_code=502, detail="Le service de paiement a répondu de façon inattendue.")
    ref.update({"status": "PENDING", "session_id": session_id, "checkout_url": url})
    return {"payment_id": ref.id, "checkout_url": url}


@router.post("/checkout")
async def checkout(body: CheckoutBody, authorization: Optional[str] = Header(None)):
    uid = (await asyncio.to_thread(verify_token, authorization))["uid"]
    return await asyncio.to_thread(_checkout_sync, uid, body.plan)


# ── 2. Vérification auprès de SasPay et activation ───────────────────────────
FINAL_SESSION_FAILURES = {"EXPIRED", "CANCELLED", "CANCELED", "FAILED"}


def _activate(ref, transaction_id: str) -> None:
    """Passe le paiement à PAID et prolonge la formule, une seule fois même en cas d'appels concurrents."""
    @firestore.transactional
    def run(tx):
        snap = ref.get(transaction=tx)
        p = snap.to_dict() or {}
        if p.get("status") == "PAID":
            return None
        quota_ref = db.collection("quotas").document(p["uid"])
        q = quota_ref.get(transaction=tx).to_dict() or {}
        current = q.get("plan_until")
        start = current if isinstance(current, datetime) and current > _now() and q.get("plan") != "gratuit" else _now()
        until = start + timedelta(days=int(p.get("duration_days") or 30))
        tx.update(ref, {"status": "PAID", "paid_at": _now(), "transaction_id": transaction_id, "plan_until": until})
        tx.set(quota_ref, {"user_id": p["uid"], "plan": p["plan"], "plan_until": until,
                           "daily_limits": _get_plan_limits_sync(p["plan"]),
                           "updated_at": firestore.SERVER_TIMESTAMP}, merge=True)
        tx.set(db.collection("users").document(p["uid"]),
               {"plan": p["plan"], "statut_paiement": True, "updatedAt": firestore.SERVER_TIMESTAMP}, merge=True)
        return until

    run(db.transaction())


def _refresh_sync(ref) -> Dict[str, Any]:
    """Relit l'état réel chez SasPay et met à jour le paiement. Renvoie le paiement à jour."""
    p = ref.get().to_dict() or {}
    if p.get("status") != "PENDING" or not p.get("session_id"):
        return p
    st = saspay("GET", f"/checkout-sessions/{p['session_id']}/status/")
    session_status = str(st.get("status") or "").upper()
    tx_id, tx_status = st.get("transaction_id"), str(st.get("transaction_status") or "").upper()
    if session_status == "PAID" and tx_status == "SUCCESS" and tx_id:
        # Double contrôle sur la transaction elle-même : statut, montant et devise.
        v = saspay("GET", f"/payments/{tx_id}/verify/")
        try:
            amount_ok = abs(float(v.get("requested_amount") or 0) - float(p["amount"])) < 0.01
        except (TypeError, ValueError):
            amount_ok = False
        if str(v.get("status") or "").upper() == "SUCCESS" and amount_ok and v.get("currency") == p.get("currency"):
            _activate(ref, tx_id)
        else:
            ref.update({"status": "REVIEW", "error": "montant, devise ou statut inattendu à la vérification"})
    elif session_status in FINAL_SESSION_FAILURES:
        # Un échec de transaction seul ne clôt rien : sur le checkout hébergé, le client peut
        # réessayer tant que la session est ouverte. Seul un état final de la session compte.
        ref.update({"status": "FAILED", "session_status": session_status})
    return ref.get().to_dict() or {}


def _public(pid: str, p: Dict[str, Any]) -> Dict[str, Any]:
    until = p.get("plan_until")
    return {
        "id": pid, "status": p.get("status"), "plan": p.get("plan"), "amount": p.get("amount"),
        "currency": p.get("currency"), "duration_days": p.get("duration_days"),
        "plan_until": until.isoformat() if isinstance(until, datetime) else None,
        "checkout_url": p.get("checkout_url") if p.get("status") == "PENDING" else None,
    }


def _status_sync(uid: str, pid: str) -> Dict[str, Any]:
    ref = db.collection("payments").document(pid)
    snap = ref.get()
    if not snap.exists or (snap.to_dict() or {}).get("uid") != uid:
        raise HTTPException(status_code=404, detail="Paiement introuvable")
    try:
        p = _refresh_sync(ref)
    except PaymentUnavailable as e:
        print(f"⚠️ SasPay statut {pid}: {e}")
        p = snap.to_dict() or {}
    return _public(pid, p)


@router.get("/mine")
async def my_payments(authorization: Optional[str] = Header(None)):
    uid = (await asyncio.to_thread(verify_token, authorization))["uid"]

    def run():
        docs = db.collection("payments").where(filter=FieldFilter("uid", "==", uid)).stream()
        rows = [_public(d.id, d.to_dict() or {}) | {"created_at": (d.to_dict() or {}).get("created_at")} for d in docs]
        rows = [r for r in rows if r["status"] in {"PAID", "PENDING", "REVIEW"}]
        rows.sort(key=lambda r: r["created_at"] or datetime.min.replace(tzinfo=timezone.utc), reverse=True)
        for r in rows:
            r["created_at"] = r["created_at"].isoformat() if isinstance(r["created_at"], datetime) else None
        return {"payments": rows[:20]}

    return await asyncio.to_thread(run)


@router.get("/{payment_id}")
async def payment_status(payment_id: str, authorization: Optional[str] = Header(None)):
    uid = (await asyncio.to_thread(verify_token, authorization))["uid"]
    return await asyncio.to_thread(_status_sync, uid, payment_id)


# ── 3. Webhook SasPay ────────────────────────────────────────────────────────
def valid_signature(raw: bytes, signature: str, timestamp: str, secret: str) -> bool:
    try:
        if abs(int(time.time()) - int(timestamp)) > WEBHOOK_TOLERANCE_S:
            return False
    except (TypeError, ValueError):
        return False
    expected = hmac.new(secret.encode(), f"{timestamp}.".encode() + raw, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature or "")


def _recheck_pending_sync() -> int:
    """Le contenu du webhook sert seulement de signal : on revérifie les paiements en attente."""
    since = _now() - timedelta(days=2)
    pending = [d for d in db.collection("payments").where(filter=FieldFilter("status", "==", "PENDING")).stream()
               if isinstance((d.to_dict() or {}).get("created_at"), datetime) and d.to_dict()["created_at"] > since]
    done = 0
    for d in pending[:50]:
        try:
            before = (d.to_dict() or {}).get("status")
            after = _refresh_sync(d.reference).get("status")
            done += int(after != before)
        except PaymentUnavailable as e:
            print(f"⚠️ Webhook, revérification {d.id}: {e}")
    return done


@router.get("/webhook")
async def webhook_ping():
    return {"ok": True}


@router.post("/webhook")
async def webhook(request: Request,
                  x_webhook_signature: Optional[str] = Header(None),
                  x_webhook_timestamp: Optional[str] = Header(None)):
    raw = await request.body()
    secret = (os.getenv("SASPAY_WEBHOOK_SECRET") or "").strip()
    # SasPay teste l'adresse à la création du webhook, avant que le secret soit connu ici :
    # une requête non signée reçoit 200 mais ne déclenche rien.
    if not x_webhook_signature or not secret:
        return {"ok": True, "ignored": True}
    if not valid_signature(raw, x_webhook_signature or "", x_webhook_timestamp or "", secret):
        raise HTTPException(status_code=401, detail="Signature invalide")
    try:
        event = json.loads(raw)
    except ValueError:
        raise HTTPException(status_code=400, detail="Corps invalide")
    if event.get("event") in {"transaction.success", "transaction.failed", "transaction.cancelled"}:
        changed = await asyncio.to_thread(_recheck_pending_sync)
        return {"ok": True, "updated": changed}
    return {"ok": True}
