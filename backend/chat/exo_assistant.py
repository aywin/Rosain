# chatbot/chat/exo_assistant.py

import asyncio
import io
from datetime import datetime
from typing import Any, Dict, List, Optional

from fastapi import File, Header, Query, UploadFile
from fastapi.responses import JSONResponse
from PIL import Image
from pydantic import BaseModel, Field

from google.genai import types
from manager import model_json, log_question, log_success, log_error, log_info
from manager.auth_guard import require_user
from manager.quota_manager import (
    QuotaUnavailable, db, get_quota_warning_level, release_quota, reserve_quota,
)
from chat.json_utils import safe_json_loads
from chat.exo_prompts import build_exo_system, EXTRACTION_PROMPT
from chat.runner import block, run_assistant


# ─── CONTEXTE CHARGÉ CÔTÉ SERVEUR ───────────────────────────────────────────────
# Les exercices de la plateforme sont relus dans Firestore à partir de leur identifiant :
# le navigateur ne fournit plus ni énoncé ni corrigé. Seuls les exercices apportés par
# l'élève lui-même (photo, PDF) arrivent avec leur texte, borné et isolé du prompt.

MAX_EXERCISES = 6
MAX_STATEMENT = 4000
MAX_HISTORY = 6


class ExoRef(BaseModel):
    id: str = Field(..., max_length=200)
    source: Optional[str] = Field("platform", max_length=20)
    title: Optional[str] = Field(None, max_length=300)
    statement: Optional[str] = Field(None, max_length=20_000)


class HistoryItem(BaseModel):
    role: str = Field(..., max_length=20)
    content: str = Field(..., max_length=20_000)


class ExoAssistantRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=2000)
    user_level: Optional[str] = Field(None, max_length=100)
    user_subject: Optional[str] = Field(None, max_length=100)
    exo_id: Optional[str] = Field(None, max_length=200)
    exercises: List[ExoRef] = Field(default_factory=list)
    history: List[HistoryItem] = Field(default_factory=list)


def _platform_exercises_sync(ids: List[str]) -> Dict[str, Dict[str, Any]]:
    if not ids:
        return {}
    snaps = db.get_all([db.collection("exercises").document(i) for i in ids])
    return {s.id: (s.to_dict() or {}) for s in snaps if s.exists}


def _exercise_text(n: int, title: str, data: Dict[str, Any], main: bool) -> str:
    head = f"Exercice {data.get('order') or n}{' (exercice principal, ouvert par l élève)' if main else ''}"
    meta = [f"Titre : {title}"]
    if data.get("difficulty"):
        meta.append(f"Difficulté : {data['difficulty']}")
    tags = data.get("tags")
    if tags:
        meta.append(f"Mots-clés : {', '.join(tags) if isinstance(tags, list) else tags}")
    if data.get("has_solution"):
        meta.append("Un corrigé existe : guide l'élève sans le recopier.")
    return f"{head}\n" + "\n".join(meta) + f"\nÉnoncé :\n{data.get('statement') or '(énoncé non disponible)'}"


def _build_contents(req: ExoAssistantRequest) -> str:
    refs = req.exercises[:MAX_EXERCISES]
    if req.exo_id and all(r.id != req.exo_id for r in refs):
        refs = [ExoRef(id=req.exo_id)] + refs[: MAX_EXERCISES - 1]
    platform_ids = [r.id for r in refs if (r.source or "platform") == "platform"]
    stored = _platform_exercises_sync(platform_ids)

    parts: List[str] = []
    for n, r in enumerate(refs, start=1):
        if (r.source or "platform") == "platform":
            d = stored.get(r.id)
            if d is None:
                continue
            data = {"order": d.get("order"), "difficulty": d.get("difficulty"), "tags": d.get("tags"),
                    "statement": (d.get("statement_text") or "")[:MAX_STATEMENT],
                    "has_solution": bool(d.get("solution_text") or d.get("solution_files"))}
            title = d.get("title") or "Sans titre"
        else:
            data = {"statement": (r.statement or "")[:MAX_STATEMENT]}
            title = (r.title or "Exercice de l'élève")[:300]
        parts.append(_exercise_text(n, title, data, main=(r.id == req.exo_id)))

    history = "\n".join(
        f"{'Élève' if h.role == 'user' else 'Assistant'} : {h.content[:1500]}" for h in req.history[-MAX_HISTORY:]
    )
    return (
        block("exercices", "\n\n".join(parts), 30_000)
        + block("historique", history, 10_000)
        + block("question_eleve", req.question, 2000)
    )


# ─── ROUTE : ASSISTANT EXO (questions texte) ───────────────────────────────────

async def ai_assistant_exo_post(req: ExoAssistantRequest, authorization: Optional[str] = Header(None)):
    uid = await require_user(authorization)
    log_question(req.question, f"Exercice: {req.exo_id or 'aucun'} | {len(req.exercises)} sélectionné(s)")
    contents = await asyncio.to_thread(_build_contents, req)
    return await run_assistant(uid, "exo_assistant", build_exo_system(req.user_level or "", req.user_subject or ""),
                               contents, extra={"exo_id": req.exo_id})


# ─── ROUTE : EXTRACTION IMAGE ──────────────────────────────────────────────────

async def extract_exercise_from_image(
    user_id: str = Query(...),
    file: UploadFile = File(...),
    authorization: Optional[str] = Header(None),
):
    await require_user(authorization, user_id)
    quota_info: Optional[Dict[str, Any]] = None
    try:
        log_info(f"Extraction image pour user {user_id}", "📷")
        # Upload image → quota image_upload
        try:
            quota_info = await reserve_quota(user_id, "image_upload")
        except QuotaUnavailable:
            return JSONResponse(content={"error": "Service momentanément indisponible"}, status_code=503)

        if not quota_info["allowed"]:
            warning_level = get_quota_warning_level(quota_info["percentage"])
            return JSONResponse(
                content={
                    "error": "Quota quotidien dépassé",
                    "message": "Vous avez atteint votre limite pour aujourd'hui.",
                    "quota": {
                        "used": quota_info["used"],
                        "limit": quota_info["limit"],
                        "remaining": quota_info["remaining"],
                        "percentage": quota_info["percentage"],
                        "warning_level": warning_level,
                    },
                },
                status_code=429,
            )

        image_data = await file.read(5 * 1024 * 1024 + 1)

        if len(image_data) > 5 * 1024 * 1024:
            await release_quota(user_id, "image_upload")
            return JSONResponse(content={"error": "Image trop lourde (max 5MB)"}, status_code=400)

        image = Image.open(io.BytesIO(image_data))

        max_size = 2048
        if image.width > max_size or image.height > max_size:
            image.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)
            buffer = io.BytesIO()
            image.save(buffer, format=image.format or "PNG")
            image_data = buffer.getvalue()

        mime_type = f"image/{image.format.lower() if image.format else 'png'}"

        response = await model_json.generate_content_async([
            EXTRACTION_PROMPT,
            types.Part.from_bytes(data=image_data, mime_type=mime_type),
        ])

        extracted = safe_json_loads(response.text)

        if not extracted.get("success"):
            await release_quota(user_id, "image_upload")
            return JSONResponse(
                content={
                    "error": extracted.get("error", "Impossible d'extraire l'exercice"),
                    "warning": extracted.get("warning"),
                },
                status_code=400,
            )

        new_used = quota_info["used"]
        new_remaining = quota_info["remaining"]
        new_percentage = quota_info["percentage"]
        warning_level = get_quota_warning_level(new_percentage)
        log_success(f"Exercice extrait | Quota image_upload: {new_used}/{quota_info['limit']}")

        return JSONResponse(content={
            "success": True,
            "exercise": {
                "id": f"photo_{int(datetime.now().timestamp() * 1000)}",
                "title": extracted.get("title", "Exercice (Photo)"),
                "statement": extracted.get("statement", ""),
                "questions": extracted.get("questions", []),
                "difficulty": extracted.get("difficulty", "moyen"),
                "tags": extracted.get("tags", []),
                "source": "photo",
                "warning": extracted.get("warning"),
            },
            "quota": {
                "used": new_used,
                "limit": quota_info["limit"],
                "remaining": new_remaining,
                "percentage": new_percentage,
                "warning_level": warning_level,
            },
            "timestamp": datetime.now().isoformat(),
        })

    except Exception as e:
        # L'unité n'est rendue que si elle avait été réservée (quota_info défini et accordé).
        if quota_info and quota_info.get("allowed"):
            await release_quota(user_id, "image_upload")
        log_error(e, "Extraction image")
        return JSONResponse(content={"error": "Erreur lors de l'analyse de l'image"}, status_code=500)