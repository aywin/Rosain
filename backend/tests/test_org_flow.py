import time
import uuid

import pytest
from firebase_admin import auth as fb_auth


@pytest.fixture()
def school(env):
    """Une école avec un administrateur, une classe et un enseignant assigné."""
    sa = env.user("superadmin")
    r = env.client.post("/org", json={"name": "Ecole test"}, headers=env.h(sa))
    assert r.status_code == 200, r.text
    org = r.json()
    env.orgs.append(org["id"])
    admin = env.user("parent")
    assert env.client.post("/org/join", json={"code": org["adminInvite"]["code"]}, headers=env.h(admin)).status_code == 200
    cid = env.client.post(f"/org/{org['id']}/classes", json={"name": "6e A"}, headers=env.h(admin)).json()["id"]
    return {"id": org["id"], "sa": sa, "admin": admin, "class": cid}


def invite(env, s, role, class_id=None, max_uses=30):
    r = env.client.post(f"/org/{s['id']}/invites", json={"role": role, "classId": class_id, "maxUses": max_uses}, headers=env.h(s["admin"]))
    assert r.status_code == 200, r.text
    return r.json()["code"]


def test_only_superadmin_creates_org(env):
    u = env.user("parent")
    assert env.client.post("/org", json={"name": "Pirate"}, headers=env.h(u)).status_code == 403


def test_admin_code_is_single_use_and_overview_is_restricted(env, school):
    other = env.user("eleve")
    code = env.client.get  # placeholder to keep flake quiet
    inv = env.client.post(f"/org/{school['id']}/invites", json={"role": "admin", "maxUses": 1}, headers=env.h(school["admin"])).json()["code"]
    assert env.client.post("/org/join", json={"code": inv}, headers=env.h(other)).status_code == 200
    third = env.user("eleve")
    assert env.client.post("/org/join", json={"code": inv}, headers=env.h(third)).status_code == 410
    assert env.client.get(f"/org/{school['id']}/overview", headers=env.h(third)).status_code == 403


def test_invite_limit_is_enforced_under_concurrency(env, school):
    from concurrent.futures import ThreadPoolExecutor
    code = invite(env, school, "student", school["class"], max_uses=2)
    users = [env.user("eleve") for _ in range(6)]
    with ThreadPoolExecutor(max_workers=6) as pool:
        codes = list(pool.map(lambda u: env.client.post("/org/join", json={"code": code}, headers=env.h(u)).status_code, users))
    assert codes.count(200) == 2, codes


def test_bad_codes_are_rate_limited(env):
    u = env.user("eleve")
    results = [env.client.post("/org/join", json={"code": f"BAD{i:05d}"}, headers=env.h(u)).status_code for i in range(10)]
    assert results[:8] == [404] * 8
    assert results[8:] == [429, 429]


def test_existing_account_gets_invitation_not_membership(env, school):
    victim = env.user("eleve", name="NomSecret")
    email = f"{victim}@example.com"
    fb_auth.create_user(uid=victim, email=email, password="Tmp!pass123")
    csv = f"nom;prenom;email;classe\nX;Y;{email};6e A\n"
    r = env.client.post(f"/org/{school['id']}/import", json={"csv": csv}, headers=env.h(school["admin"]))
    assert r.status_code == 200 and r.json()["summary"]["invite"] == 1
    ov = env.client.get(f"/org/{school['id']}/overview", headers=env.h(school["admin"])).json()
    assert victim not in [p["uid"] for p in ov["people"]]
    assert "NomSecret" not in str(ov)
    assert env.client.get("/org/mine", headers=env.h(victim)).json()["pending"][0]["orgId"] == school["id"]
    assert env.client.post(f"/org/invitations/{school['id']}/accept", headers=env.h(victim)).status_code == 200
    ov = env.client.get(f"/org/{school['id']}/overview", headers=env.h(school["admin"])).json()
    assert victim in [p["uid"] for p in ov["people"]]


def test_import_creates_accounts_and_reports_errors(env, school):
    tag = uuid.uuid4().hex[:6]
    csv = f"nom,prenom,email,classe\nA,B,zz-e2e-{tag}a@example.com,6e A\nA,B,zz-e2e-{tag}a@example.com,6e A\nC,D,pas-un-email,6e A\n"
    s = env.client.post(f"/org/{school['id']}/import", json={"csv": csv}, headers=env.h(school["admin"])).json()["summary"]
    assert s == {"cree": 1, "invite": 0, "ignore": 0, "erreur": 2}


def test_teacher_group_is_synced_with_class(env, school):
    teacher = env.user("eleve")
    env.client.post("/org/join", json={"code": invite(env, school, "teacher")}, headers=env.h(teacher))
    student = env.user("eleve")
    assert env.client.post(f"/org/{school['id']}/classes/{school['class']}/teachers", json={"uid": student}, headers=env.h(school["admin"])).status_code == 400
    assert env.client.post(f"/org/{school['id']}/classes/{school['class']}/teachers", json={"uid": teacher}, headers=env.h(school["admin"])).status_code == 200
    gid = f"org_{school['class']}_{teacher}"
    groups = env.firestore.collection("groups")
    assert groups.document(gid).get().to_dict()["studentIds"] == []
    env.client.post("/org/join", json={"code": invite(env, school, "student", school["class"])}, headers=env.h(student))
    g = groups.document(gid).get().to_dict()
    assert g["studentIds"] == [student] and g["managed"] is True and g["teacherId"] == teacher
    assert env.client.delete(f"/org/{school['id']}/classes/{school['class']}", headers=env.h(school["admin"])).status_code == 200
    assert not groups.document(gid).get().exists


def test_stats_count_only_completed_work(env, school):
    student = env.user("eleve")
    env.client.post("/org/join", json={"code": invite(env, school, "student", school["class"])}, headers=env.h(student))
    db = env.firestore
    db.collection("videoProgress").document(f"{student}_v1").set({"userId": student, "videoId": "v1", "completed": True, "updatedAt": __import__("datetime").datetime.now(__import__("datetime").timezone.utc)})
    db.collection("videoProgress").document(f"{student}_v2").set({"userId": student, "videoId": "v2", "completed": False, "updatedAt": __import__("datetime").datetime.now(__import__("datetime").timezone.utc)})
    db.collection("exerciseProgress").document(f"{student}_e1").set({"userId": student, "exoId": "e1", "attemptType": "last", "scorePercent": 80, "completedAt": __import__("datetime").datetime.now(__import__("datetime").timezone.utc)})
    db.collection("exerciseProgress").document(f"{student}_e1_first").set({"userId": student, "exoId": "e1", "attemptType": "first", "scorePercent": 40, "completedAt": __import__("datetime").datetime.now(__import__("datetime").timezone.utc)})
    time.sleep(0.5)
    ov = env.client.get(f"/org/{school['id']}/overview", headers=env.h(school["admin"])).json()
    row = next(p for p in ov["people"] if p["uid"] == student)
    assert (row["videos"], row["exos"], row["avgScore"]) == (1, 1, 80)
    assert ov["totals"]["active7"] == 1


def test_last_admin_cannot_be_removed(env, school):
    r = env.client.delete(f"/org/{school['id']}/members/{school['admin']}", headers=env.h(school["admin"]))
    assert r.status_code == 400
