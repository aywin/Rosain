"""Programmes : modules, chapitres disponibles ou à venir, progression, gestion admin."""
import sys
import uuid

import pytest


@pytest.fixture()
def prog(env, monkeypatch):
    import manager.auth_guard as ag
    monkeypatch.setattr(ag, "verify_token", sys.modules["org.router"].verify_token)
    sys.modules["content.router"].verify_token = sys.modules["org.router"].verify_token
    sys.modules["content.programs"].clear_cache()
    db = env.firestore
    tag = "zz-e2e-" + uuid.uuid4().hex[:8]
    ids = {k: f"{tag}-{k}" for k in ("lvl", "sub", "c1", "c2", "c3", "v1", "v2")}
    db.collection("levels").document(ids["lvl"]).set({"name": "Niveau test"})
    db.collection("subjects").document(ids["sub"]).set({"name": "Matière test"})
    for i, k in enumerate(("c1", "c2", "c3"), start=1):
        db.collection("courses").document(ids[k]).set({"title": f"Chapitre {i}", "level_id": ids["lvl"], "subject_id": ids["sub"], "order": i, "access": "premium"})
    db.collection("videos").document(ids["v1"]).set({"courseId": ids["c1"], "title": "a"})
    db.collection("videos").document(ids["v2"]).set({"courseId": ids["c1"], "title": "b"})
    for coll, k in (("levels", "lvl"), ("subjects", "sub"), ("courses", "c1"), ("courses", "c2"), ("courses", "c3"), ("videos", "v1"), ("videos", "v2")):
        env.docs.append((coll, ids[k]))
    return ids


def test_admin_builds_modules_and_program_page_reflects_them(env, prog):
    admin, c = env.user("superadmin"), env.client
    h = env.h(admin)
    r = c.post("/admin/modules", json={"level_id": prog["lvl"], "subject_id": prog["sub"], "title": "Module A", "order": 1}, headers=h)
    mid = r.json()["id"]
    env.docs.append(("modules", mid))
    assert c.post(f"/admin/courses/{prog['c1']}/module", json={"module_id": mid}, headers=h).status_code == 200
    assert c.post(f"/admin/courses/{prog['c2']}/module", json={"module_id": mid}, headers=h).status_code == 200
    # Un élève ne gère pas les modules
    assert c.post("/admin/modules", json={"level_id": "x", "subject_id": "y", "title": "Z"}, headers=env.h(env.user("eleve"))).status_code == 403

    p = c.get(f"/content/programs/{prog['lvl']}/{prog['sub']}").json()   # lecture publique
    assert [m["title"] for m in p["modules"]] == ["Module A"]
    chap = p["modules"][0]["chapters"]
    assert [x["title"] for x in chap] == ["Chapitre 1", "Chapitre 2"]
    assert chap[0]["videos"] == 2 and chap[0]["available"] is True and chap[1]["available"] is False
    assert [x["title"] for x in p["others"]] == ["Chapitre 3"]
    assert "url" not in str(p) and "done" not in str(p)
    assert p["totals"] == {"chapters": 3, "available": 1, "videos": 2, "exos": 0}

    ctx = c.get(f"/content/programs/chapter/{prog['c2']}").json()
    assert ctx["module"]["title"] == "Module A" and ctx["prev"]["id"] == prog["c1"]
    assert ctx["next"] is None  # c3 n'a encore aucun contenu : on n'y envoie pas l'élève
    assert ctx["title"] == "Chapitre 2"
    assert c.get(f"/content/programs/chapter/{prog['c3']}").json()["prev"]["id"] == prog["c1"]  # c2 (vide) est sauté

    listing = c.get("/content/programs").json()
    mine = [x for x in listing["programs"] if x["level_id"] == prog["lvl"]][0]
    assert mine["chapters"] == 3 and mine["available"] == 1 and mine["modules"] == 1
    assert listing["chapters"][prog["c2"]]["available"] is False

    # Supprimer le module garde les chapitres
    assert c.delete(f"/admin/modules/{mid}", headers=h).status_code == 200
    p = c.get(f"/content/programs/{prog['lvl']}/{prog['sub']}").json()
    assert p["modules"] == [] and len(p["others"]) == 3


def test_progress_is_added_for_signed_in_student(env, prog):
    u = env.user("eleve")
    db = env.firestore
    db.collection("videoProgress").document(f"{u}_{prog['v1']}").set({"userId": u, "videoId": prog["v1"], "completed": True})
    env.client.post("/content/enroll", json={"courseId": prog["c1"]}, headers=env.h(u))
    p = env.client.get(f"/content/programs/{prog['lvl']}/{prog['sub']}", headers=env.h(u)).json()
    c1 = [x for x in p["others"] if x["id"] == prog["c1"]][0]
    assert c1["done"] == {"videos": 1, "exos": 0} and c1["enrolled"] is True
    assert p["totals"]["done_videos"] == 1


def test_module_must_match_chapter_program(env, prog):
    admin = env.user("superadmin")
    h = env.h(admin)
    mid = env.client.post("/admin/modules", json={"level_id": "autre", "subject_id": prog["sub"], "title": "X"}, headers=h).json()["id"]
    env.docs.append(("modules", mid))
    assert env.client.post(f"/admin/courses/{prog['c1']}/module", json={"module_id": mid}, headers=h).status_code == 400
