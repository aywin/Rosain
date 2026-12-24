"""Administration : comptes (pagination, rôles, effacement complet) et cours (cascade)."""
import sys
import uuid

import pytest


@pytest.fixture()
def admin(env, monkeypatch):
    import manager.auth_guard as ag
    monkeypatch.setattr(ag, "verify_token", sys.modules["org.router"].verify_token)
    return env.user("superadmin")


def test_admin_only(env, admin):
    u = env.user("eleve")
    assert env.client.get("/admin/users", headers=env.h(u)).status_code == 403
    assert env.client.delete(f"/admin/users/{admin}", headers=env.h(u)).status_code == 403


def test_users_are_paginated(env, admin):
    for _ in range(3):
        env.user("eleve")
    first = env.client.get("/admin/users?limit=2", headers=env.h(admin)).json()
    assert len(first["users"]) == 2 and first["next_cursor"]
    second = env.client.get(f"/admin/users?limit=2&cursor={first['next_cursor']}", headers=env.h(admin)).json()
    assert not {u["uid"] for u in first["users"]} & {u["uid"] for u in second["users"]}


def test_role_change_is_validated(env, admin):
    u = env.user("eleve")
    h = env.h(admin)
    assert env.client.post(f"/admin/users/{u}/role", json={"role": "student"}, headers=h).status_code == 400
    assert env.client.post(f"/admin/users/{u}/role", json={"role": " Parent "}, headers=h).json()["role"] == "parent"
    # On ne se retire pas soi-même ses droits
    assert env.client.post(f"/admin/users/{admin}/role", json={"role": "eleve"}, headers=h).status_code == 400


def test_delete_user_erases_personal_data(env, admin):
    db = env.firestore
    student, parent, teacher = env.user("eleve"), env.user("parent"), env.user("tuteur")
    db.collection("users").document(parent).update({"linkedStudents": [student]})
    tag = uuid.uuid4().hex[:8]
    db.collection("enrollments").document(f"zz-e2e-{tag}").set({"id_user": student, "id_course": "c"})
    db.collection("chatHistory").document(f"{student}_video").set({"messages": []})
    db.collection("groups").document(f"zz-e2e-g{tag}").set({"teacherId": teacher, "studentIds": [student], "managed": False})
    db.collection("submissions").document(f"{student}_a{tag}").set({"studentId": student, "assignmentId": f"a{tag}"})
    db.collection("quotas").document(student).set({"plan": "gratuit"})
    env.docs.append(("groups", f"zz-e2e-g{tag}"))

    r = env.client.delete(f"/admin/users/{student}", headers=env.h(admin))
    assert r.status_code == 200, r.text
    assert not db.collection("users").document(student).get().exists
    assert not db.collection("quotas").document(student).get().exists
    assert not db.collection("chatHistory").document(f"{student}_video").get().exists
    assert not db.collection("enrollments").document(f"zz-e2e-{tag}").get().exists
    assert not db.collection("submissions").document(f"{student}_a{tag}").get().exists
    assert db.collection("groups").document(f"zz-e2e-g{tag}").get().to_dict()["studentIds"] == []
    assert db.collection("users").document(parent).get().to_dict()["linkedStudents"] == []

    # Supprimer l'enseignant supprime aussi son groupe (non géré par une école)
    assert env.client.delete(f"/admin/users/{teacher}", headers=env.h(admin)).status_code == 200
    assert not db.collection("groups").document(f"zz-e2e-g{tag}").get().exists
    # Pas d'auto-suppression
    assert env.client.delete(f"/admin/users/{admin}", headers=env.h(admin)).status_code == 400


def test_delete_course_cascades_and_renumbers(env, admin):
    db = env.firestore
    tag = "zz-e2e-" + uuid.uuid4().hex[:8]
    lvl, sub = f"{tag}-lvl", f"{tag}-sub"
    for i, name in enumerate(("a", "b", "c"), start=1):
        db.collection("courses").document(f"{tag}-{name}").set({"title": name, "level_id": lvl, "subject_id": sub, "order": i})
        env.docs.append(("courses", f"{tag}-{name}"))
    cid = f"{tag}-b"
    db.collection("videos").document(f"{tag}-v").set({"courseId": cid, "title": "v"})
    db.collection("transcripts").document(f"{tag}-v").set({"segments": []})
    db.collection("quizzes").document(f"{tag}-q").set({"videoId": f"{tag}-v", "questions": []})
    db.collection("app_exercises").document(f"{tag}-x").set({"courseId": cid, "questions": []})
    db.collection("videoProgress").document(f"{tag}-vp").set({"userId": "x", "videoId": f"{tag}-v"})
    db.collection("enrollments").document(f"{tag}-e").set({"id_user": "x", "id_course": cid})

    r = env.client.delete(f"/admin/courses/{cid}", headers=env.h(admin))
    assert r.status_code == 200, r.text
    for coll, did in (("courses", cid), ("videos", f"{tag}-v"), ("transcripts", f"{tag}-v"), ("quizzes", f"{tag}-q"),
                      ("app_exercises", f"{tag}-x"), ("videoProgress", f"{tag}-vp"), ("enrollments", f"{tag}-e")):
        assert not db.collection(coll).document(did).get().exists, coll
    assert db.collection("courses").document(f"{tag}-c").get().to_dict()["order"] == 2


def test_exercise_solution_is_stored_apart(env, admin):
    db, h = env.firestore, env.h(admin)
    r = env.client.post("/admin/exercises", json={"data": {"title": "T", "statement_text": "S", "solution_text": "SOL",
                                                           "solution_files": ["", "https://f/s.pdf"], "hack": "x"}}, headers=h)
    exo_id = r.json()["id"]
    env.docs += [("exercises", exo_id), ("exercise_solutions", exo_id)]
    pub = db.collection("exercises").document(exo_id).get().to_dict()
    assert pub["has_solution"] is True and "solution_text" not in pub and "hack" not in pub
    assert env.client.get(f"/admin/exercises/{exo_id}/solution", headers=h).json()["solution_files"] == ["https://f/s.pdf"]
    assert env.client.put(f"/admin/exercises/{exo_id}", json={"data": {"title": "T2", "solution_text": ""}}, headers=h).status_code == 200
    assert db.collection("exercises").document(exo_id).get().to_dict()["has_solution"] is False
    assert env.client.delete(f"/admin/exercises/{exo_id}", headers=h).status_code == 200
    assert not db.collection("exercise_solutions").document(exo_id).get().exists


def test_course_delete_handles_bank_exercises(env, admin):
    db = env.firestore
    tag = "zz-e2e-" + uuid.uuid4().hex[:8]
    cid, other = f"{tag}-c", f"{tag}-o"
    db.collection("courses").document(cid).set({"title": "c", "level_id": f"{tag}-l", "subject_id": f"{tag}-s", "order": 1})
    db.collection("exercises").document(f"{tag}-only").set({"course_id": cid, "course_ids": [cid]})
    db.collection("exercise_solutions").document(f"{tag}-only").set({"solution_text": "x"})
    db.collection("exercises").document(f"{tag}-shared").set({"course_id": cid, "course_ids": [cid, other]})
    env.docs += [("courses", cid), ("exercises", f"{tag}-shared")]

    r = env.client.delete(f"/admin/courses/{cid}", headers=env.h(admin))
    assert r.status_code == 200, r.text
    assert not db.collection("exercises").document(f"{tag}-only").get().exists
    assert not db.collection("exercise_solutions").document(f"{tag}-only").get().exists
    shared = db.collection("exercises").document(f"{tag}-shared").get().to_dict()
    assert shared["course_id"] == other and shared["course_ids"] == [other]


def test_video_quiz_and_app_exercise_deletes_cascade(env, admin):
    db, h = env.firestore, env.h(admin)
    tag = "zz-e2e-" + uuid.uuid4().hex[:8]
    v = f"{tag}-v"
    db.collection("videos").document(v).set({"courseId": "c"})
    db.collection("transcripts").document(v).set({"segments": []})
    db.collection("quizzes").document(f"{tag}-q").set({"videoId": v})
    db.collection("quizResponses").document(f"{tag}-r").set({"quizId": f"{tag}-q", "userId": "x"})
    db.collection("videoProgress").document(f"{tag}-vp").set({"videoId": v, "userId": "x"})
    db.collection("quizzes").document(f"{tag}-q2").set({"courseId": "c"})
    db.collection("quizResponses").document(f"{tag}-r2").set({"quizId": f"{tag}-q2", "userId": "x"})
    db.collection("app_exercises").document(f"{tag}-x").set({"courseId": "c"})
    db.collection("exerciseProgress").document(f"{tag}-xp").set({"exoId": f"{tag}-x", "userId": "x"})

    assert env.client.delete(f"/admin/videos/{v}", headers=env.h(env.user("eleve"))).status_code == 403
    assert env.client.delete(f"/admin/videos/{v}", headers=h).status_code == 200
    assert env.client.delete(f"/admin/quizzes/{tag}-q2", headers=h).status_code == 200
    assert env.client.delete(f"/admin/app-exercises/{tag}-x", headers=h).status_code == 200
    for coll, did in (("videos", v), ("transcripts", v), ("quizzes", f"{tag}-q"), ("quizResponses", f"{tag}-r"),
                      ("videoProgress", f"{tag}-vp"), ("quizzes", f"{tag}-q2"), ("quizResponses", f"{tag}-r2"),
                      ("app_exercises", f"{tag}-x"), ("exerciseProgress", f"{tag}-xp")):
        assert not db.collection(coll).document(did).get().exists, (coll, did)
