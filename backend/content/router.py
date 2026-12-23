# content/router.py
"""Contenu pédagogique servi par le backend : accès, correction et progression.

Pourquoi : les règles Firestore ne peuvent pas (1) réserver un cours premium à ses
inscrits sans fragiliser les requêtes, ni (2) empêcher un navigateur d'écrire un
faux score. Ici, le serveur :
  - ne livre vidéos / quiz / exercices qu'à une personne autorisée ;
  - ne renvoie JAMAIS les bonnes réponses avant une tentative ;
  - corrige lui-même quiz et exercices, puis écrit la progression ;
  - borne la progression vidéo par le temps réellement écoulé.
Les collections concernées sont fermées en écriture au client (firestore.rules).
"""
import asyncio
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Header, HTTPException
from google.cloud.firestore_v1.base_query import FieldFilter
from pydantic import BaseModel, Field

from manager.auth_guard import verify_token
from manager.quota_manager import db

router = APIRouter(prefix="/content", tags=["Contenu"])

# Cours gratuits historiques : sert tant que le champ `access` n'est pas renseigné sur le cours.
FREE_FALLBACK = {"HxkLc38XSrZsj0J2A1wW", "sA8txrEkWg80LVlcME8n", "GctXVocsgaIvFOmeg3yd"}
STAFF_ROLES = {"superadmin", "tuteur", "tuteur/prof", "teacher"}
SECRET_KEYS = {"correct", "isCorrect"}


# ── Utilitaires ───────────────────────────────────────────────────────────────
def _now() -> datetime:
    return datetime.now(timezone.utc)


def _strip(obj: Any) -> Any:
    """Retire récursivement tout indicateur de bonne réponse."""
    if isinstance(obj, dict):
        return {k: _strip(v) for k, v in obj.items() if k not in SECRET_KEYS}
    if isinstance(obj, list):
        return [_strip(v) for v in obj]
    return obj


def _jsonable(obj: Any) -> Any:
    if isinstance(obj, dict):
        return {k: _jsonable(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_jsonable(v) for v in obj]
    return obj.isoformat() if hasattr(obj, "isoformat") else obj


def _role(uid: str) -> str:
    snap = db.collection("users").document(uid).get()
    return str((snap.to_dict() or {}).get("role") or "").strip().lower() if snap.exists else ""


def _get(coll: str, doc_id: str) -> Dict[str, Any]:
    snap = db.collection(coll).document(doc_id).get()
    if not snap.exists:
        raise HTTPException(status_code=404, detail="Introuvable")
    return {"id": snap.id, **(snap.to_dict() or {})}


def is_free(course_id: str, course: Dict[str, Any]) -> bool:
    access = course.get("access")
    return access == "free" or (access is None and course_id in FREE_FALLBACK)


def is_entitled(uid: str, course_id: str, course: Dict[str, Any]) -> bool:
    if is_free(course_id, course) or _role(uid) in STAFF_ROLES:
        return True
    q = (db.collection("enrollments")
         .where(filter=FieldFilter("id_user", "==", uid))
         .where(filter=FieldFilter("id_course", "==", course_id)).limit(1))
    return any(True for _ in q.stream())


def require_entitled(uid: str, course_id: str) -> Dict[str, Any]:
    course = _get("courses", course_id)
    if not is_entitled(uid, course_id, course):
        raise HTTPException(status_code=403, detail="Inscrivez-vous à ce cours pour y accéder")
    return course


async def _uid(authorization: Optional[str]) -> str:
    return (await asyncio.to_thread(verify_token, authorization))["uid"]


# ── Catalogue et plan d'un cours (titres seulement) ───────────────────────────
def _outline_sync(uid: str, course_id: str) -> Dict[str, Any]:
    course = _get("courses", course_id)
    videos = [{"type": "video", "id": d.id, "title": (d.to_dict() or {}).get("title", ""), "order": (d.to_dict() or {}).get("order", 0)}
              for d in db.collection("videos").where(filter=FieldFilter("courseId", "==", course_id)).stream()]
    exos = [{"type": "exo", "id": d.id, "title": (d.to_dict() or {}).get("title", ""), "videoAfter": (d.to_dict() or {}).get("videoAfter")}
            for d in db.collection("app_exercises").where(filter=FieldFilter("courseId", "==", course_id)).stream()]
    enrolled = any(True for _ in (db.collection("enrollments")
                   .where(filter=FieldFilter("id_user", "==", uid))
                   .where(filter=FieldFilter("id_course", "==", course_id)).limit(1).stream()))
    return {
        "enrolled": enrolled,
        "access": "free" if is_free(course_id, course) else "premium",
        "entitled": is_entitled(uid, course_id, course),
        "videos": videos, "exos": exos,
    }


@router.get("/courses/{course_id}/outline")
async def outline(course_id: str, authorization: Optional[str] = Header(None)):
    uid = await _uid(authorization)
    return await asyncio.to_thread(_outline_sync, uid, course_id)


@router.get("/videos")
async def video_titles(authorization: Optional[str] = Header(None)):
    """Titres de toutes les vidéos (sans lien) : suivi de progression."""
    await _uid(authorization)

    def run():
        return {"videos": [{"id": d.id, "title": (d.to_dict() or {}).get("title", ""), "courseId": (d.to_dict() or {}).get("courseId")}
                           for d in db.collection("videos").stream()]}

    return await asyncio.to_thread(run)


@router.get("/exos")
async def exo_list(course_id: Optional[str] = None, authorization: Optional[str] = Header(None)):
    """Plan des exercices interactifs d'un cours (titres seulement)."""
    await _uid(authorization)

    def run():
        q = db.collection("app_exercises")
        if course_id:
            q = q.where(filter=FieldFilter("courseId", "==", course_id))
        return {"exos": [{"id": d.id, "title": (d.to_dict() or {}).get("title", ""), "courseId": (d.to_dict() or {}).get("courseId"),
                          "videoAfter": (d.to_dict() or {}).get("videoAfter")} for d in q.stream()]}

    return await asyncio.to_thread(run)


# ── Lecture d'un cours (autorisé) ─────────────────────────────────────────────
def _play_sync(uid: str, course_id: str) -> Dict[str, Any]:
    require_entitled(uid, course_id)
    vids = list(db.collection("videos").where(filter=FieldFilter("courseId", "==", course_id)).stream())
    video_ids = [v.id for v in vids]
    quizzes: Dict[str, List[Dict[str, Any]]] = {}
    for i in range(0, len(video_ids), 30):
        for q in db.collection("quizzes").where(filter=FieldFilter("videoId", "in", video_ids[i:i + 30])).stream():
            d = q.to_dict() or {}
            quizzes.setdefault(d.get("videoId"), []).append(_strip({"id": q.id, **d}))
    transcripts: Dict[str, Any] = {}
    for t in db.get_all([db.collection("transcripts").document(v) for v in video_ids]):
        if t.exists:
            transcripts[t.id] = (t.to_dict() or {}).get("segments", [])
    videos = []
    for v in vids:
        d = v.to_dict() or {}
        videos.append({"id": v.id, "title": d.get("title", ""), "url": d.get("url", ""), "order": d.get("order", 0), "quizzes": quizzes.get(v.id, [])})
    exos = [_strip({"id": e.id, **(e.to_dict() or {})}) for e in db.collection("app_exercises").where(filter=FieldFilter("courseId", "==", course_id)).stream()]
    return _jsonable({"videos": videos, "exos": exos, "transcripts": transcripts})


@router.get("/courses/{course_id}/play")
async def play(course_id: str, authorization: Optional[str] = Header(None)):
    uid = await _uid(authorization)
    return await asyncio.to_thread(_play_sync, uid, course_id)


@router.get("/exos/{exo_id}")
async def get_exo(exo_id: str, authorization: Optional[str] = Header(None)):
    uid = await _uid(authorization)

    def run():
        exo = _get("app_exercises", exo_id)
        require_entitled(uid, exo.get("courseId", ""))
        return _jsonable(_strip(exo))

    return await asyncio.to_thread(run)


# ── Quiz dans la vidéo ────────────────────────────────────────────────────────
class QuizAnswers(BaseModel):
    answers: Dict[str, int] = Field(default_factory=dict)  # index de question -> index de réponse


def _quiz_course(quiz: Dict[str, Any]) -> str:
    if quiz.get("courseId"):
        return quiz["courseId"]
    return _get("videos", quiz.get("videoId", "_")).get("courseId", "")


def _correct_index(q: Dict[str, Any]) -> int:
    for i, a in enumerate(q.get("answers", [])):
        if a.get("correct"):
            return i
    return -1


def _check_quiz_sync(uid: str, quiz_id: str, body: QuizAnswers) -> Dict[str, Any]:
    quiz = _get("quizzes", quiz_id)
    course_id = _quiz_course(quiz)
    require_entitled(uid, course_id)
    questions = quiz.get("questions", [])
    user_answers = {int(k): v for k, v in body.answers.items() if k.isdigit()}
    correct_answers = {i: _correct_index(q) for i, q in enumerate(questions)}
    per_q = [user_answers.get(i) == correct_answers[i] for i in range(len(questions))]
    score = round(100 * sum(per_q) / len(questions)) if questions else 0

    # Firestore n'accepte que des clés texte dans une map.
    data = {"quizId": quiz_id, "userId": uid, "videoId": quiz.get("videoId"), "courseId": course_id,
            "userAnswers": {str(k): v for k, v in user_answers.items()},
            "correctAnswers": {str(k): v for k, v in correct_answers.items()}, "isCorrect": score}
    last = db.collection("quizResponses").document(f"{uid}_{quiz_id}_last")
    first = db.collection("quizResponses").document(f"{uid}_{quiz_id}_first")
    if not first.get().exists:
        first.set({**data, "attemptType": "first", "submittedAt": _now()})
    last.set({**data, "attemptType": "last", "submittedAt": _now()})
    return {"allCorrect": all(per_q) if questions else True, "perQuestion": per_q, "score": score}


@router.post("/quizzes/{quiz_id}/check")
async def check_quiz(quiz_id: str, body: QuizAnswers, authorization: Optional[str] = Header(None)):
    uid = await _uid(authorization)
    return await asyncio.to_thread(_check_quiz_sync, uid, quiz_id, body)


@router.post("/quizzes/{quiz_id}/correction")
async def quiz_correction(quiz_id: str, authorization: Optional[str] = Header(None)):
    """Bonnes réponses : seulement après une tentative enregistrée."""
    uid = await _uid(authorization)

    def run():
        quiz = _get("quizzes", quiz_id)
        require_entitled(uid, _quiz_course(quiz))
        if not db.collection("quizResponses").document(f"{uid}_{quiz_id}_last").get().exists:
            raise HTTPException(status_code=403, detail="Répondez d'abord au quiz")
        return {"correct": [_correct_index(q) for q in quiz.get("questions", [])]}

    return await asyncio.to_thread(run)


# ── Exercice interactif (QCM) ─────────────────────────────────────────────────
class ExoAnswers(BaseModel):
    answers: Dict[str, List[int]] = Field(default_factory=dict)  # index de question -> options cochées


def _submit_exo_sync(uid: str, exo_id: str, body: ExoAnswers) -> Dict[str, Any]:
    exo = _get("app_exercises", exo_id)
    course_id = exo.get("courseId", "")
    require_entitled(uid, course_id)
    questions = exo.get("questions", [])
    results: List[bool] = []
    correct: List[List[int]] = []
    for qi, q in enumerate(questions):
        opts = q.get("options", [])
        right = [i for i, o in enumerate(opts) if o.get("isCorrect")]
        chosen = set(body.answers.get(str(qi), []))
        correct.append(right)
        results.append(all((i in chosen) == bool(o.get("isCorrect")) for i, o in enumerate(opts)))
    total = len(questions)
    score = sum(results)
    pct = round(100 * score / total) if total else 0
    data = {"userId": uid, "exoId": exo_id, "courseId": course_id, "score": score, "total": total, "scorePercent": pct,
            "answers": {f"{exo_id}-{k}": v for k, v in body.answers.items()}}
    last = db.collection("exerciseProgress").document(f"{uid}_{exo_id}")
    first = db.collection("exerciseProgress").document(f"{uid}_{exo_id}_first")
    if not first.get().exists:
        first.set({**data, "attemptType": "first", "completedAt": _now()})
    last.set({**data, "attemptType": "last", "completedAt": _now()})
    return {"results": results, "score": score, "total": total, "scorePercent": pct, "correct": correct}


@router.post("/exos/{exo_id}/submit")
async def submit_exo(exo_id: str, body: ExoAnswers, authorization: Optional[str] = Header(None)):
    uid = await _uid(authorization)
    return await asyncio.to_thread(_submit_exo_sync, uid, exo_id, body)


# ── Progression vidéo (bornée par le temps réel) ──────────────────────────────
class VideoProgress(BaseModel):
    position: float = Field(ge=0, le=60 * 60 * 6)
    duration: float = Field(ge=0, le=60 * 60 * 6)


COMPLETION_WATCH_RATIO = 0.5  # il faut avoir réellement regardé au moins la moitié


def _server_duration(video_id: str) -> float:
    """Durée estimée côté serveur : fin du dernier segment de la transcription."""
    snap = db.collection("transcripts").document(video_id).get()
    segs = (snap.to_dict() or {}).get("segments", []) if snap.exists else []
    return max((float(s.get("start", 0)) + float(s.get("duration", 0)) for s in segs), default=0.0)


def _progress_sync(uid: str, video_id: str, body: VideoProgress) -> Dict[str, Any]:
    video = _get("videos", video_id)
    course_id = video.get("courseId", "")
    require_entitled(uid, course_id)
    ref = db.collection("videoProgress").document(f"{uid}_{video_id}")
    snap = ref.get()
    prev = (snap.to_dict() or {}) if snap.exists else {}

    now = _now()
    prev_pos = float(prev.get("lastPosition", 0) or 0)
    # Anciennes données (sans watchedSec) : on reprend la position atteinte comme temps déjà regardé.
    watched = float(prev.get("watchedSec", prev_pos))
    last_ts = prev.get("serverTs")
    elapsed = min((now - last_ts).total_seconds(), 600) if last_ts else 0
    allowed = elapsed * 1.5 + (30 if not last_ts else 20)  # marge pour la lecture accélérée
    watched += min(max(0.0, body.position - prev_pos), allowed)

    duration = max(body.duration, _server_duration(video_id))
    position = max(prev_pos, body.position)
    completed = bool(prev.get("completed")) or (
        duration > 0 and position >= duration - 1 and watched >= COMPLETION_WATCH_RATIO * duration)
    ref.set({
        "userId": uid, "videoId": video_id, "courseId": course_id,
        "minutesWatched": position / 60, "minutesRemaining": max(0.0, duration - position) / 60,
        "lastPosition": position, "completed": completed, "watchedSec": watched, "serverTs": now, "updatedAt": now,
    }, merge=True)
    return {"completed": completed, "lastPosition": position}


@router.post("/videos/{video_id}/progress")
async def video_progress(video_id: str, body: VideoProgress, authorization: Optional[str] = Header(None)):
    uid = await _uid(authorization)
    return await asyncio.to_thread(_progress_sync, uid, video_id, body)


# ── Inscription ───────────────────────────────────────────────────────────────
class EnrollBody(BaseModel):
    courseId: str


def _enroll_sync(uid: str, course_id: str) -> Dict[str, Any]:
    course = _get("courses", course_id)
    # Point d'extension du paiement : aujourd'hui, l'inscription à tout cours reste libre.
    # Le jour où le paiement ouvre, c'est ici qu'on vérifiera le plan de la personne.
    existing = (db.collection("enrollments")
                .where(filter=FieldFilter("id_user", "==", uid))
                .where(filter=FieldFilter("id_course", "==", course["id"])).limit(1).stream())
    if any(True for _ in existing):
        return {"ok": True, "already": True}
    db.collection("enrollments").add({"id_user": uid, "id_course": course["id"], "date_inscription": _now()})
    return {"ok": True, "already": False}


@router.post("/enroll")
async def enroll(body: EnrollBody, authorization: Optional[str] = Header(None)):
    uid = await _uid(authorization)
    return await asyncio.to_thread(_enroll_sync, uid, body.courseId)


# ───────────────────────── Corrigés des exercices (banque PDF/LaTeX) ─────────────────────────
# Les corrigés vivent dans `exercise_solutions/{id}` (lisible par l'admin seulement) et sont
# servis ici. Règle : un élève ne voit pas le corrigé d'un exercice qui fait partie d'un
# devoir qu'il n'a pas encore rendu ; dans tous les autres cas il le voit.

SUBMITTED = {"submitted", "corrected"}


def _assignment_has_exercise(a: Dict[str, Any], exo_id: str) -> bool:
    if a.get("contentId") == exo_id and (a.get("contentSource") or "exercises") == "exercises":
        return True
    return any(isinstance(s, dict) and s.get("id") == exo_id and (s.get("source") or "exercises") == "exercises"
               for s in (a.get("selectedExercises") or []))


def _pending_homework(uid: str, exo_id: str) -> Optional[str]:
    """Titre d'un devoir non rendu contenant l'exercice, sinon None."""
    import sys
    student_assignments = sys.modules["directory.router"]._student_assignments_sync
    for a in student_assignments({"uid": uid}):
        if not _assignment_has_exercise(a, exo_id):
            continue
        sub = db.collection("submissions").document(f"{uid}_{a['id']}").get()
        status = (sub.to_dict() or {}).get("status") if sub.exists else None
        if status not in SUBMITTED:
            return a.get("title") or "un devoir"
    return None


def _solution_sync(uid: str, exo_id: str) -> Dict[str, Any]:
    exo = db.collection("exercises").document(exo_id).get()
    if not exo.exists:
        raise HTTPException(status_code=404, detail="Exercice introuvable")
    if _role(uid) not in STAFF_ROLES:
        pending = _pending_homework(uid, exo_id)
        if pending:
            raise HTTPException(status_code=403, detail=f"Le corrigé sera disponible quand vous aurez rendu « {pending} ».")
    sol = db.collection("exercise_solutions").document(exo_id).get()
    data = (sol.to_dict() or {}) if sol.exists else (exo.to_dict() or {})  # repli : données pas encore migrées
    files = [f for f in (data.get("solution_files") or []) if f]
    return {"solution_text": data.get("solution_text") or "", "solution_files": files}


@router.get("/exercises/{exo_id}/solution")
async def exercise_solution(exo_id: str, authorization: Optional[str] = Header(None)):
    uid = await _uid(authorization)
    return await asyncio.to_thread(_solution_sync, uid, exo_id)
