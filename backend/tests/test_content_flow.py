"""Accès, correction et progression côté serveur."""
import datetime
import uuid

import pytest


def _patch_verify():
    import sys
    sys.modules["content.router"].verify_token = sys.modules["org.router"].verify_token


@pytest.fixture()
def course(env):
    _patch_verify()
    db = env.firestore
    tag = "zz-e2e-" + uuid.uuid4().hex[:8]
    ids = {k: f"{tag}-{k}" for k in ("course", "video", "quiz", "exo", "free")}
    db.collection("courses").document(ids["course"]).set({"title": "Cours premium test", "access": "premium"})
    db.collection("courses").document(ids["free"]).set({"title": "Cours gratuit test", "access": "free"})
    db.collection("videos").document(ids["video"]).set({"title": "Vidéo", "url": "https://youtu.be/AAAAAAAAAAA", "courseId": ids["course"], "order": 1})
    db.collection("transcripts").document(ids["video"]).set({"segments": [{"start": 0, "duration": 50, "text": "a"}, {"start": 50, "duration": 50, "text": "b"}]})
    db.collection("quizzes").document(ids["quiz"]).set({
        "videoId": ids["video"], "courseId": ids["course"], "timestamp": 10,
        "questions": [{"text": "2+2 ?", "answers": [{"text": "3", "correct": False}, {"text": "4", "correct": True}]}]})
    db.collection("app_exercises").document(ids["exo"]).set({
        "title": "QCM", "courseId": ids["course"], "videoAfter": ids["video"],
        "questions": [{"question": "Pairs ?", "options": [{"text": "2", "isCorrect": True}, {"text": "3", "isCorrect": False}, {"text": "4", "isCorrect": True}]}]})
    for coll, key in (("courses", "course"), ("courses", "free"), ("videos", "video"), ("transcripts", "video"), ("quizzes", "quiz"), ("app_exercises", "exo")):
        env.docs.append((coll, ids[key]))
    return ids


def test_premium_content_requires_enrollment(env, course):
    u = env.user("eleve")
    c = env.client
    assert c.get(f"/content/courses/{course['course']}/play", headers=env.h(u)).status_code == 403
    assert c.get(f"/content/exos/{course['exo']}", headers=env.h(u)).status_code == 403
    out = c.get(f"/content/courses/{course['course']}/outline", headers=env.h(u)).json()
    assert out["entitled"] is False and out["access"] == "premium"
    assert "url" not in str(out["videos"])  # le plan ne révèle pas les liens
    assert c.post("/content/enroll", json={"courseId": course["course"]}, headers=env.h(u)).status_code == 200
    r = c.get(f"/content/courses/{course['course']}/play", headers=env.h(u))
    assert r.status_code == 200
    assert "AAAAAAAAAAA" in str(r.json()["videos"])


def test_free_course_needs_no_enrollment_and_requires_login(env, course):
    u = env.user("eleve")
    # le cours gratuit n'a pas de vidéo ici, mais l'accès doit être accepté
    assert env.client.get(f"/content/courses/{course['free']}/play", headers=env.h(u)).status_code == 200
    assert env.client.get(f"/content/courses/{course['free']}/play").status_code == 401


def test_answers_never_sent_before_an_attempt(env, course):
    u = env.user("eleve")
    env.client.post("/content/enroll", json={"courseId": course["course"]}, headers=env.h(u))
    payload = env.client.get(f"/content/courses/{course['course']}/play", headers=env.h(u)).text
    assert '"correct"' not in payload and '"isCorrect"' not in payload
    assert '"isCorrect"' not in env.client.get(f"/content/exos/{course['exo']}", headers=env.h(u)).text
    assert env.client.post(f"/content/quizzes/{course['quiz']}/correction", headers=env.h(u)).status_code == 403


def test_quiz_is_graded_by_the_server(env, course):
    u = env.user("eleve")
    env.client.post("/content/enroll", json={"courseId": course["course"]}, headers=env.h(u))
    wrong = env.client.post(f"/content/quizzes/{course['quiz']}/check", json={"answers": {"0": 0}}, headers=env.h(u)).json()
    assert wrong["allCorrect"] is False and wrong["score"] == 0
    assert env.client.post(f"/content/quizzes/{course['quiz']}/correction", headers=env.h(u)).json()["correct"] == [1]
    right = env.client.post(f"/content/quizzes/{course['quiz']}/check", json={"answers": {"0": 1}}, headers=env.h(u)).json()
    assert right["allCorrect"] is True and right["score"] == 100
    db = env.firestore.collection("quizResponses")
    assert db.document(f"{u}_{course['quiz']}_first").get().to_dict()["isCorrect"] == 0   # la première tentative est conservée
    assert db.document(f"{u}_{course['quiz']}_last").get().to_dict()["isCorrect"] == 100


def test_exercise_is_graded_by_the_server(env, course):
    u = env.user("eleve")
    env.client.post("/content/enroll", json={"courseId": course["course"]}, headers=env.h(u))
    r = env.client.post(f"/content/exos/{course['exo']}/submit", json={"answers": {"0": [0, 2]}}, headers=env.h(u)).json()
    assert r["results"] == [True] and r["scorePercent"] == 100 and r["correct"] == [[0, 2]]
    r = env.client.post(f"/content/exos/{course['exo']}/submit", json={"answers": {"0": [0]}}, headers=env.h(u)).json()
    assert r["results"] == [False] and r["scorePercent"] == 0
    assert env.firestore.collection("exerciseProgress").document(f"{u}_{course['exo']}_first").get().to_dict()["scorePercent"] == 100


def test_video_completion_cannot_be_faked_by_jumping_to_the_end(env, course):
    u = env.user("eleve")
    env.client.post("/content/enroll", json={"courseId": course["course"]}, headers=env.h(u))
    url = f"/content/videos/{course['video']}/progress"
    # Tricheur : annonce d'emblée la fin de la vidéo (durée 100 s d'après la transcription) avec une durée truquée.
    r = env.client.post(url, json={"position": 100, "duration": 5}, headers=env.h(u)).json()
    assert r["completed"] is False
    # Lecteur honnête : la position avance avec le temps réel (on recule l'horloge serveur pour le simuler).
    ref = env.firestore.collection("videoProgress").document(f"{u}_{course['video']}")
    ref.update({"lastPosition": 0, "watchedSec": 0, "completed": False})
    for pos in (15, 30, 45, 60, 75, 90, 100):
        ref.update({"serverTs": datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(seconds=20)})
        r = env.client.post(url, json={"position": pos, "duration": 100}, headers=env.h(u)).json()
    assert r["completed"] is True


def test_progress_is_closed_to_non_enrolled_users(env, course):
    u = env.user("eleve")
    assert env.client.post(f"/content/videos/{course['video']}/progress", json={"position": 10, "duration": 100}, headers=env.h(u)).status_code == 403


def test_solution_hidden_during_unsubmitted_homework(env, course):
    db = env.firestore
    tag = "zz-e2e-" + course["course"][-8:]
    exo_id, other_id, aid, gid = f"{tag}-pdf", f"{tag}-pdf2", f"{tag}-asg", f"{tag}-grp"
    student, teacher = env.user("eleve"), env.user("tuteur")
    db.collection("exercises").document(exo_id).set({"title": "E", "statement_text": "Énoncé", "has_solution": True})
    db.collection("exercise_solutions").document(exo_id).set({"solution_text": "CORRIGE", "solution_files": ["", "https://f/x.pdf"]})
    db.collection("exercises").document(other_id).set({"title": "F", "solution_text": "ANCIEN-FORMAT"})
    db.collection("groups").document(gid).set({"teacherId": teacher, "studentIds": [student], "managed": False})
    db.collection("assignments").document(aid).set({"title": "Devoir 1", "teacherId": teacher, "groupIds": [gid],
                                                   "selectedExercises": [{"id": exo_id, "source": "exercises", "title": "E"}]})
    for coll, did in (("exercises", exo_id), ("exercise_solutions", exo_id), ("exercises", other_id), ("groups", gid), ("assignments", aid)):
        env.docs.append((coll, did))
    c, h = env.client, env.h(student)

    r = c.get(f"/content/exercises/{exo_id}/solution", headers=h)
    assert r.status_code == 403 and "Devoir 1" in r.json()["detail"]
    # L'enseignant voit toujours le corrigé
    assert c.get(f"/content/exercises/{exo_id}/solution", headers=env.h(teacher)).json()["solution_text"] == "CORRIGE"
    # Un exercice hors devoir reste consultable (et l'ancien format est relu en repli)
    assert c.get(f"/content/exercises/{other_id}/solution", headers=h).json()["solution_text"] == "ANCIEN-FORMAT"
    # Une fois le devoir rendu, le corrigé est disponible
    db.collection("submissions").document(f"{student}_{aid}").set({"studentId": student, "assignmentId": aid, "status": "submitted"})
    env.docs.append(("submissions", f"{student}_{aid}"))
    r = c.get(f"/content/exercises/{exo_id}/solution", headers=h)
    assert r.status_code == 200 and r.json() == {"solution_text": "CORRIGE", "solution_files": ["https://f/x.pdf"]}
