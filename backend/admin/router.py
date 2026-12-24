# backend/admin/router.py
"""Opérations d'administration qui ne doivent pas se faire depuis le navigateur.

- Comptes : liste paginée, changement de rôle validé, suppression complète
  (compte de connexion + toutes les données personnelles, droit à l'effacement).
- Cours : suppression en cascade (vidéos, transcriptions, quiz, exercices, inscriptions
  et progression liées) et renumérotation atomique de l'ordre.

Réservé au rôle superadmin.
"""
import asyncio
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Header, HTTPException
from firebase_admin import auth as fb_auth
from google.cloud import firestore as gcf
from google.cloud.firestore_v1.base_query import FieldFilter
from google.cloud.firestore_v1.field_path import FieldPath
from pydantic import BaseModel, Field

from manager import auth_guard
from manager.quota_manager import db

router = APIRouter(prefix="/admin", tags=["admin"])

# Rôles reconnus par le site et les règles Firestore.
ROLES = {"eleve", "parent", "tuteur", "superadmin"}


def norm_role(value: Any) -> str:
    return str(value or "").strip().lower()


def _require_admin_sync(authorization: Optional[str]) -> str:
    uid = auth_guard.verify_token(authorization)["uid"]
    snap = db.collection("users").document(uid).get()
    if not snap.exists or norm_role((snap.to_dict() or {}).get("role")) != "superadmin":
        raise HTTPException(status_code=403, detail="Réservé aux administrateurs")
    return uid


def _superadmin_count() -> int:
    return sum(1 for d in db.collection("users").stream() if norm_role((d.to_dict() or {}).get("role")) == "superadmin")


def _delete_where(collection: str, field: str, value: Any) -> int:
    n = 0
    batch = db.batch()
    for d in db.collection(collection).where(filter=FieldFilter(field, "==", value)).stream():
        batch.delete(d.reference)
        n += 1
        if n % 400 == 0:
            batch.commit()
            batch = db.batch()
    batch.commit()
    return n


def _delete_in(collection: str, field: str, values: List[str]) -> int:
    n = 0
    for i in range(0, len(values), 30):
        chunk = values[i:i + 30]
        if not chunk:
            continue
        batch = db.batch()
        for d in db.collection(collection).where(filter=FieldFilter(field, "in", chunk)).stream():
            batch.delete(d.reference)
            n += 1
        batch.commit()
    return n


# ───────────────────────── Comptes ─────────────────────────

USER_FIELDS = ("nom", "prenom", "email", "role", "plan", "createdAt")


@router.get("/users")
async def list_users(limit: int = 50, cursor: Optional[str] = None, q: Optional[str] = None,
                     authorization: Optional[str] = Header(None)):
    """Comptes par pages (ordre stable par identifiant). `q` : début d'adresse e-mail."""
    limit = max(1, min(limit, 200))

    def run():
        _require_admin_sync(authorization)
        if q:
            prefix = q.strip().lower()
            query = (db.collection("users").order_by("email")
                     .start_at({"email": prefix}).end_at({"email": prefix + "\uf8ff"}).limit(limit))
            docs = list(query.stream())
            next_cursor = None
        else:
            query = db.collection("users").order_by(FieldPath.document_id()).limit(limit + 1)
            if cursor:
                query = query.start_after({FieldPath.document_id(): db.collection("users").document(cursor)})
            docs = list(query.stream())
            next_cursor = docs[limit - 1].id if len(docs) > limit else None
            docs = docs[:limit]
        users = []
        for d in docs:
            data = d.to_dict() or {}
            item = {k: data.get(k) for k in USER_FIELDS}
            item["role"] = norm_role(item["role"])
            if hasattr(item.get("createdAt"), "isoformat"):
                item["createdAt"] = item["createdAt"].isoformat()
            users.append({"uid": d.id, **item})
        return {"users": users, "next_cursor": next_cursor, "total": db.collection("users").count().get()[0][0].value}

    return await asyncio.to_thread(run)


class RoleBody(BaseModel):
    role: str = Field(..., max_length=30)


@router.post("/users/{target}/role")
async def set_role(target: str, body: RoleBody, authorization: Optional[str] = Header(None)):
    role = norm_role(body.role)
    if role not in ROLES:
        raise HTTPException(status_code=400, detail="Rôle inconnu")

    def run():
        me = _require_admin_sync(authorization)
        snap = db.collection("users").document(target).get()
        if not snap.exists:
            raise HTTPException(status_code=404, detail="Compte introuvable")
        current = norm_role((snap.to_dict() or {}).get("role"))
        if current == "superadmin" and role != "superadmin":
            if target == me:
                raise HTTPException(status_code=400, detail="Vous ne pouvez pas retirer votre propre rôle d'administrateur")
            if _superadmin_count() <= 1:
                raise HTTPException(status_code=400, detail="Il doit rester au moins un administrateur")
        snap.reference.update({"role": role, "updatedAt": gcf.SERVER_TIMESTAMP})
        return {"ok": True, "role": role}

    return await asyncio.to_thread(run)


def _erase_user(uid: str) -> Dict[str, int]:
    """Supprime le compte et tout ce qui le concerne. Idempotent."""
    stats: Dict[str, int] = {}
    org_router = __import__("sys").modules["org.router"]

    # Établissements : refuser si c'est le dernier administrateur d'une école.
    memberships = [m.to_dict() or {} for m in db.collection("org_members").where(filter=FieldFilter("userId", "==", uid)).stream()]
    for m in memberships:
        if m.get("role") == "admin":
            admins = [x for x in db.collection("org_members").where(filter=FieldFilter("orgId", "==", m["orgId"])).stream()
                      if (x.to_dict() or {}).get("role") == "admin"]
            if len(admins) <= 1:
                raise HTTPException(status_code=400, detail="Ce compte est le dernier administrateur d'un établissement : nommez-en un autre d'abord")

    # Données personnelles de l'élève
    for coll, field in (("enrollments", "id_user"), ("progress", "id_user"), ("videoProgress", "userId"),
                        ("exerciseProgress", "userId"), ("quizResponses", "userId"), ("submissions", "studentId"),
                        ("linkRequests", "parentId"), ("linkRequests", "childId"), ("org_pending", "userId")):
        stats[coll] = stats.get(coll, 0) + _delete_where(coll, field, uid)

    # Historique de l'assistant : identifiants « <uid>_... »
    hist = db.collection("chatHistory")
    for d in hist.order_by(FieldPath.document_id()).start_at({FieldPath.document_id(): hist.document(uid + "_")}) \
            .end_at({FieldPath.document_id(): hist.document(uid + "_\uf8ff")}).stream():
        d.reference.delete()
        stats["chatHistory"] = stats.get("chatHistory", 0) + 1

    # Contenus de l'enseignant (groupes non gérés, devoirs, contenus) et rendus associés
    assignment_ids = [d.id for d in db.collection("assignments").where(filter=FieldFilter("teacherId", "==", uid)).stream()]
    stats["submissions"] += _delete_in("submissions", "assignmentId", assignment_ids)
    for coll in ("assignments", "teacherContent"):
        stats[coll] = _delete_where(coll, "teacherId", uid)
    for g in db.collection("groups").where(filter=FieldFilter("teacherId", "==", uid)).stream():
        if not (g.to_dict() or {}).get("managed"):
            g.reference.delete()

    # Retirer l'identifiant des listes où il figure
    for coll, field in (("groups", "studentIds"), ("assignments", "studentIds"), ("users", "linkedStudents")):
        for d in db.collection(coll).where(filter=FieldFilter(field, "array_contains", uid)).stream():
            d.reference.update({field: gcf.ArrayRemove([uid])})

    # Établissements : adhésions, classes enseignées, groupes gérés resynchronisés
    for m in memberships:
        org_id = m["orgId"]
        db.collection("org_members").document(f"{org_id}_{uid}").delete()
        for c in db.collection("org_classes").where(filter=FieldFilter("orgId", "==", org_id)).stream():
            if uid in ((c.to_dict() or {}).get("teacherIds") or []):
                c.reference.update({"teacherIds": gcf.ArrayRemove([uid])})
                org_router._sync_class(org_id, c.id)
        if m.get("classId"):
            org_router._sync_class(org_id, m["classId"])

    for coll in ("quotas", "org_join_attempts", "users"):
        db.collection(coll).document(uid).delete()
    try:
        fb_auth.delete_user(uid)
    except fb_auth.UserNotFoundError:
        pass
    return stats


@router.delete("/users/{target}")
async def delete_user(target: str, authorization: Optional[str] = Header(None)):
    def run():
        me = _require_admin_sync(authorization)
        if target == me:
            raise HTTPException(status_code=400, detail="Vous ne pouvez pas supprimer votre propre compte ici")
        snap = db.collection("users").document(target).get()
        if snap.exists and norm_role((snap.to_dict() or {}).get("role")) == "superadmin" and _superadmin_count() <= 1:
            raise HTTPException(status_code=400, detail="Il doit rester au moins un administrateur")
        return {"ok": True, "deleted": _erase_user(target)}

    return await asyncio.to_thread(run)


# ───────────────────────── Cours ─────────────────────────

def _renumber(level_id: Any, subject_id: Any, exclude: Optional[str] = None) -> None:
    """Réattribue 1..n aux cours d'un même niveau et d'une même matière, en un seul lot."""
    docs = [d for d in db.collection("courses")
            .where(filter=FieldFilter("level_id", "==", level_id))
            .where(filter=FieldFilter("subject_id", "==", subject_id)).stream() if d.id != exclude]
    docs.sort(key=lambda d: ((d.to_dict() or {}).get("order") or 0, d.id))
    batch = db.batch()
    for i, d in enumerate(docs, start=1):
        if (d.to_dict() or {}).get("order") != i:
            batch.update(d.reference, {"order": i})
    batch.commit()


@router.delete("/courses/{course_id}")
async def delete_course(course_id: str, authorization: Optional[str] = Header(None)):
    def run():
        _require_admin_sync(authorization)
        ref = db.collection("courses").document(course_id)
        snap = ref.get()
        if not snap.exists:
            raise HTTPException(status_code=404, detail="Cours introuvable")
        course = snap.to_dict() or {}
        by_course = lambda coll: [d.id for d in db.collection(coll).where(filter=FieldFilter("courseId", "==", course_id)).stream()]
        video_ids, exo_ids = by_course("videos"), by_course("app_exercises")
        quiz_ids = list({*by_course("quizzes"),
                         *[q.id for i in range(0, len(video_ids), 30)
                           for q in db.collection("quizzes").where(filter=FieldFilter("videoId", "in", video_ids[i:i + 30])).stream()]})
        stats = {
            "videoProgress": _delete_in("videoProgress", "videoId", video_ids),
            "exerciseProgress": _delete_in("exerciseProgress", "exoId", exo_ids),
            "quizResponses": _delete_in("quizResponses", "quizId", quiz_ids),
            "enrollments": _delete_where("enrollments", "id_course", course_id),
            "progress": _delete_where("progress", "id_course", course_id),
        }
        batch = db.batch()
        for coll, ids in (("videos", video_ids), ("transcripts", video_ids), ("quizzes", quiz_ids), ("app_exercises", exo_ids)):
            for i in ids:
                batch.delete(db.collection(coll).document(i))
            stats[coll] = len(ids)
        batch.delete(ref)
        batch.commit()
        stats.update(_detach_bank_exercises(course_id))
        _renumber(course.get("level_id"), course.get("subject_id"), exclude=course_id)
        return {"ok": True, "deleted": stats}

    return await asyncio.to_thread(run)


def _detach_bank_exercises(course_id: str) -> Dict[str, int]:
    """Exercices de la banque liés au cours supprimé : retirés du cours s'ils servent ailleurs, supprimés sinon."""
    seen: Dict[str, Any] = {}
    for q in (db.collection("exercises").where(filter=FieldFilter("course_id", "==", course_id)),
              db.collection("exercises").where(filter=FieldFilter("course_ids", "array_contains", course_id))):
        for d in q.stream():
            seen[d.id] = d
    deleted = detached = 0
    batch = db.batch()
    for d in seen.values():
        data = d.to_dict() or {}
        others = [c for c in (data.get("course_ids") or []) if c and c != course_id]
        if data.get("course_id") and data.get("course_id") != course_id and data["course_id"] not in others:
            others.insert(0, data["course_id"])
        if others:
            batch.update(d.reference, {"course_ids": others, "course_id": others[0]})
            detached += 1
        else:
            batch.delete(d.reference)
            batch.delete(db.collection("exercise_solutions").document(d.id))
            deleted += 1
    batch.commit()
    return {"exercises": deleted, "exercises_detached": detached}


def _delete_quizzes_sync(quiz_ids: List[str]) -> Dict[str, int]:
    n = _delete_in("quizResponses", "quizId", quiz_ids)
    batch = db.batch()
    for i in quiz_ids:
        batch.delete(db.collection("quizzes").document(i))
    batch.commit()
    return {"quizzes": len(quiz_ids), "quizResponses": n}


@router.delete("/videos/{video_id}")
async def delete_video(video_id: str, authorization: Optional[str] = Header(None)):
    """Vidéo + transcription + quiz de la vidéo (et leurs réponses) + progression des élèves."""
    def run():
        _require_admin_sync(authorization)
        quiz_ids = [q.id for q in db.collection("quizzes").where(filter=FieldFilter("videoId", "==", video_id)).stream()]
        stats = _delete_quizzes_sync(quiz_ids)
        stats["videoProgress"] = _delete_where("videoProgress", "videoId", video_id)
        batch = db.batch()
        batch.delete(db.collection("transcripts").document(video_id))
        batch.delete(db.collection("videos").document(video_id))
        batch.commit()
        return {"ok": True, "deleted": stats}
    return await asyncio.to_thread(run)


@router.delete("/quizzes/{quiz_id}")
async def delete_quiz(quiz_id: str, authorization: Optional[str] = Header(None)):
    def run():
        _require_admin_sync(authorization)
        return {"ok": True, "deleted": _delete_quizzes_sync([quiz_id])}
    return await asyncio.to_thread(run)


@router.delete("/app-exercises/{exo_id}")
async def delete_app_exercise(exo_id: str, authorization: Optional[str] = Header(None)):
    def run():
        _require_admin_sync(authorization)
        n = _delete_where("exerciseProgress", "exoId", exo_id)
        db.collection("app_exercises").document(exo_id).delete()
        return {"ok": True, "deleted": {"app_exercises": 1, "exerciseProgress": n}}
    return await asyncio.to_thread(run)


# ───────────────────────── Banque d'exercices ─────────────────────────
# L'énoncé reste dans `exercises` (lisible par les élèves) ; le corrigé va dans
# `exercise_solutions/{id}`, servi par /content/exercises/{id}/solution.

EXO_FIELDS = {"title", "description", "difficulty", "level_id", "subject_id", "course_id", "course_ids",
              "statement_text", "statement_files", "tags", "order"}


class ExerciseBody(BaseModel):
    data: Dict[str, Any]


def _save_exercise_sync(exo_id: Optional[str], data: Dict[str, Any]) -> str:
    ref = db.collection("exercises").document(exo_id) if exo_id else db.collection("exercises").document()
    text = str(data.get("solution_text") or "")
    files = [str(f) for f in (data.get("solution_files") or []) if isinstance(f, str) and f.strip()]
    public = {k: v for k, v in data.items() if k in EXO_FIELDS}
    public.update({"has_solution": bool(text.strip() or files), "updatedAt": gcf.SERVER_TIMESTAMP,
                   "solution_text": gcf.DELETE_FIELD, "solution_files": gcf.DELETE_FIELD})
    batch = db.batch()
    batch.set(ref, public, merge=True)
    batch.set(db.collection("exercise_solutions").document(ref.id), {"solution_text": text, "solution_files": files})
    batch.commit()
    return ref.id


@router.post("/exercises")
async def create_exercise(body: ExerciseBody, authorization: Optional[str] = Header(None)):
    def run():
        _require_admin_sync(authorization)
        return {"id": _save_exercise_sync(None, body.data)}
    return await asyncio.to_thread(run)


@router.put("/exercises/{exo_id}")
async def update_exercise(exo_id: str, body: ExerciseBody, authorization: Optional[str] = Header(None)):
    def run():
        _require_admin_sync(authorization)
        if not db.collection("exercises").document(exo_id).get().exists:
            raise HTTPException(status_code=404, detail="Exercice introuvable")
        return {"id": _save_exercise_sync(exo_id, body.data)}
    return await asyncio.to_thread(run)


@router.get("/exercises/{exo_id}/solution")
async def exercise_solution_admin(exo_id: str, authorization: Optional[str] = Header(None)):
    def run():
        _require_admin_sync(authorization)
        sol = db.collection("exercise_solutions").document(exo_id).get()
        src = sol if sol.exists else db.collection("exercises").document(exo_id).get()
        d = (src.to_dict() or {}) if src.exists else {}
        return {"solution_text": d.get("solution_text") or "", "solution_files": d.get("solution_files") or []}
    return await asyncio.to_thread(run)


@router.delete("/exercises/{exo_id}")
async def delete_exercise(exo_id: str, authorization: Optional[str] = Header(None)):
    def run():
        _require_admin_sync(authorization)
        batch = db.batch()
        batch.delete(db.collection("exercises").document(exo_id))
        batch.delete(db.collection("exercise_solutions").document(exo_id))
        batch.commit()
        return {"ok": True}
    return await asyncio.to_thread(run)


# ───────────────────────── Modules d'un programme ─────────────────────────
# Programme = niveau + matière ; un module regroupe des chapitres (cours) via `module_id`.

class ModuleBody(BaseModel):
    level_id: str = Field(..., max_length=100)
    subject_id: str = Field(..., max_length=100)
    title: str = Field(..., min_length=1, max_length=200)
    description: str = Field("", max_length=1000)
    order: int = 0


class ModulePatch(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=200)
    description: Optional[str] = Field(None, max_length=1000)
    order: Optional[int] = None


class ChapterModule(BaseModel):
    module_id: Optional[str] = Field(None, max_length=100)


def _clear_programs() -> None:
    import sys
    mod = sys.modules.get("content.programs")
    if mod:
        mod.clear_cache()


@router.get("/modules")
async def list_modules(level_id: str, subject_id: str, authorization: Optional[str] = Header(None)):
    def run():
        _require_admin_sync(authorization)
        mods = [{"id": d.id, **(d.to_dict() or {})} for d in db.collection("modules")
                .where(filter=FieldFilter("level_id", "==", level_id))
                .where(filter=FieldFilter("subject_id", "==", subject_id)).stream()]
        mods.sort(key=lambda m: (m.get("order") or 0, m.get("title") or ""))
        for m in mods:
            for k, v in list(m.items()):
                if hasattr(v, "isoformat"):
                    m[k] = v.isoformat()
        return {"modules": mods}
    return await asyncio.to_thread(run)


@router.post("/modules")
async def create_module(body: ModuleBody, authorization: Optional[str] = Header(None)):
    def run():
        _require_admin_sync(authorization)
        ref = db.collection("modules").document()
        ref.set({**body.model_dump(), "title": body.title.strip(), "createdAt": gcf.SERVER_TIMESTAMP})
        _clear_programs()
        return {"id": ref.id}
    return await asyncio.to_thread(run)


@router.put("/modules/{module_id}")
async def update_module(module_id: str, body: ModulePatch, authorization: Optional[str] = Header(None)):
    def run():
        _require_admin_sync(authorization)
        ref = db.collection("modules").document(module_id)
        if not ref.get().exists:
            raise HTTPException(status_code=404, detail="Module introuvable")
        patch = {k: v for k, v in body.model_dump().items() if v is not None}
        if patch:
            ref.update({**patch, "updatedAt": gcf.SERVER_TIMESTAMP})
        _clear_programs()
        return {"ok": True}
    return await asyncio.to_thread(run)


@router.delete("/modules/{module_id}")
async def delete_module(module_id: str, authorization: Optional[str] = Header(None)):
    """Supprime le module ; ses chapitres sont conservés et deviennent « sans module »."""
    def run():
        _require_admin_sync(authorization)
        batch = db.batch()
        for c in db.collection("courses").where(filter=FieldFilter("module_id", "==", module_id)).stream():
            batch.update(c.reference, {"module_id": gcf.DELETE_FIELD})
        batch.delete(db.collection("modules").document(module_id))
        batch.commit()
        _clear_programs()
        return {"ok": True}
    return await asyncio.to_thread(run)


@router.post("/courses/{course_id}/module")
async def set_chapter_module(course_id: str, body: ChapterModule, authorization: Optional[str] = Header(None)):
    def run():
        _require_admin_sync(authorization)
        ref = db.collection("courses").document(course_id)
        snap = ref.get()
        if not snap.exists:
            raise HTTPException(status_code=404, detail="Cours introuvable")
        if body.module_id:
            m = db.collection("modules").document(body.module_id).get()
            c = snap.to_dict() or {}
            md = (m.to_dict() or {}) if m.exists else None
            if md is None or md.get("level_id") != c.get("level_id") or md.get("subject_id") != c.get("subject_id"):
                raise HTTPException(status_code=400, detail="Ce module n'appartient pas au même niveau et à la même matière")
            ref.update({"module_id": body.module_id})
        else:
            ref.update({"module_id": gcf.DELETE_FIELD})
        _clear_programs()
        return {"ok": True}
    return await asyncio.to_thread(run)
