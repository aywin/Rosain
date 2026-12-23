# backend/main.py
import sys

# Les logs contiennent des emojis : force l'UTF-8 (console Windows en cp1252)
for _s in (sys.stdout, sys.stderr):
    if hasattr(_s, "reconfigure"):
        _s.reconfigure(encoding="utf-8")

from fastapi import FastAPI, Header
from fastapi.middleware.cors import CORSMiddleware
import os
from typing import Optional

# Import des fonctions depuis les sous-modules (imports relatifs)
from chat.video_assistant import (
    ai_assistant_text_post,
    AssistantRequest
)

from chat.exo_assistant import ai_assistant_exo_post, extract_exercise_from_image
from chat.quota_info import get_user_quotas  # ✅ Nouveau import

# Import du router transcription
from transcript import router as transcript_router
from directory import router as directory_router
from org import router as org_router
from content import router as content_router
from content.programs import router as programs_router
from admin import router as admin_router
from payments import router as payments_router
from manager.auth_guard import require_user

# Origines autorisées : valeurs par défaut + variable ALLOWED_ORIGINS (séparées par des virgules)
ALLOWED_ORIGINS = [
    "http://localhost:3000",
    "http://localhost:3001",
    "https://rosaine-academy.org",
    "https://www.rosaine-academy.org",
    "https://rosaine-academy.vercel.app",
    "https://rosaine.vercel.app",
] + [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()]

app = FastAPI()

# Configuration CORS SÉCURISÉE
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)

# === ENDPOINTS CHAT ===
app.post("/ai_assistant_exo")(ai_assistant_exo_post)

app.post("/assistant/extract-exercise")(extract_exercise_from_image)

# ✅ ENDPOINT QUOTA
app.get("/quota")(get_user_quotas)

# Route POST pour l'assistant avec transcription
@app.post("/ai_assistant_chat")
async def assistant_chat(request: AssistantRequest, authorization: Optional[str] = Header(None)):
    uid = await require_user(authorization, request.user_id)
    return await ai_assistant_text_post(request, uid)

# === ENDPOINTS TRANSCRIPTION ===
app.include_router(transcript_router)

# === ANNUAIRE (profils liés, contrôlé côté serveur) ===
app.include_router(directory_router)

# === CONTENU (accès, correction, progression) ===
app.include_router(content_router)
app.include_router(programs_router)

# === ADMINISTRATION (comptes, suppression en cascade) ===
app.include_router(admin_router)

# === PAIEMENT DES FORMULES (SasPay) ===
app.include_router(payments_router)

# === ORGANISATIONS (écoles) ===
app.include_router(org_router)

@app.get("/")
async def root():
    return {"message": "Backend plateforme de cours - OK"}

if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PORT", 8000))
    uvicorn.run(
        app,
        host="0.0.0.0",
        port=port,
        log_level="info"
    )