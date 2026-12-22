# backend/chat/video_assistant.py
"""Assistant vidéo : le contexte (titres, transcription) est chargé côté serveur.

Le navigateur n'envoie que la question, l'identifiant de la vidéo et la position de
lecture. L'accès à la vidéo est vérifié comme pour le lecteur (inscription, cours
gratuit ou personnel) : l'assistant ne peut pas servir à lire une transcription premium.
"""
import asyncio
from typing import Any, Dict, Optional

from fastapi import HTTPException
from pydantic import BaseModel, Field

from content.router import is_entitled
from manager import log_question
from manager.quota_manager import db
from chat.runner import block, run_assistant


class AssistantRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=2000)
    video_id: Optional[str] = Field(None, max_length=200)
    current_time: Optional[float] = None
    # Champs envoyés par les anciennes versions du site : acceptés mais ignorés.
    user_id: Optional[str] = None


SYSTEM = """
Tu es un assistant pédagogique qui aide un élève à comprendre la vidéo de cours qu'il regarde.

CAPACITÉS :
- Tu disposes de la transcription horodatée de la vidéo quand elle existe.
- Si l'élève demande une plage (ex : « de 4:00 à 5:00 »), cite ce passage.
- Format de citation : « À [MM:SS], le prof dit : '[texte]' ».

MATHS EN LATEX :
- Inline : $x^2$, $\\frac{a}{b}$, $\\sqrt{x}$ ; ensembles : $\\mathbb{R}$, $\\mathbb{N}$.

STRUCTURE DE RÉPONSE :
📺 [Citation avec timing si pertinent]
💡 [Explication simple]
📝 [Exemple concret]
✅ [Question de vérification]

STYLE : bienveillant, phrases courtes, 5 à 8 phrases sauf explication complexe.
"""


def _fmt(seconds: float) -> str:
    s = max(0, int(seconds or 0))
    return f"{s // 60}:{s % 60:02d}"


def _context_sync(uid: str, video_id: str) -> Dict[str, Any]:
    vsnap = db.collection("videos").document(video_id).get()
    if not vsnap.exists:
        raise HTTPException(status_code=404, detail="Vidéo introuvable")
    video = vsnap.to_dict() or {}
    course_id = video.get("courseId") or ""
    csnap = db.collection("courses").document(course_id).get() if course_id else None
    course = (csnap.to_dict() or {}) if csnap is not None and csnap.exists else {}
    if not is_entitled(uid, course_id, course):
        raise HTTPException(status_code=403, detail="Inscrivez-vous à ce cours pour utiliser l'assistant")

    def name(col: str, doc_id: Optional[str]) -> str:
        if not doc_id:
            return ""
        s = db.collection(col).document(doc_id).get()
        return (s.to_dict() or {}).get("name", "") if s.exists else ""

    tsnap = db.collection("transcripts").document(video_id).get()
    segments = (tsnap.to_dict() or {}).get("segments", []) if tsnap.exists else []
    transcript = "\n".join(f"[{_fmt(s.get('start', 0))}] {s.get('text', '')}" for s in segments if isinstance(s, dict))
    return {
        "video_title": video.get("title", ""),
        "course_title": course.get("title", ""),
        "level": name("levels", course.get("level_id")),
        "subject": name("subjects", course.get("subject_id")),
        "transcript": transcript,
    }


async def ai_assistant_text_post(request: AssistantRequest, uid: str):
    ctx: Dict[str, Any] = {}
    if request.video_id:
        ctx = await asyncio.to_thread(_context_sync, uid, request.video_id)

    log_question(request.question, f"Vidéo: {ctx.get('video_title') or 'aucune'}")
    context = "\n".join(filter(None, [
        f"Cours : {ctx['course_title']}" if ctx.get("course_title") else "",
        f"Niveau : {ctx['level']}" if ctx.get("level") else "",
        f"Matière : {ctx.get('subject') or 'Mathématiques'}",
        f"Vidéo : {ctx['video_title']}" if ctx.get("video_title") else "",
        f"Position de lecture : {_fmt(request.current_time)}" if request.current_time is not None else "",
    ]))
    contents = (
        f"CONTEXTE :\n{context}\n\n"
        + block("transcription", ctx.get("transcript"), 60_000)
        + block("question_eleve", request.question, 2000)
    )
    return await run_assistant(uid, "video_assistant", SYSTEM, contents)
