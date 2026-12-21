# manager/auth_guard.py
"""Authentification des appels : jeton Firebase obligatoire.

Sans cela, n'importe qui pourrait appeler l'IA avec un `user_id` inventé et
consommer le budget Gemini. Le `user_id` reçu doit correspondre au jeton.
"""
import asyncio
from typing import Any, Dict, Optional

from fastapi import HTTPException
from firebase_admin import auth as fb_auth

from manager.quota_manager import db


def verify_token(authorization: Optional[str]) -> Dict[str, Any]:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Jeton d'authentification manquant")
    try:
        return fb_auth.verify_id_token(authorization.split(" ", 1)[1].strip())
    except Exception:
        raise HTTPException(status_code=401, detail="Jeton d'authentification invalide")


async def require_user(authorization: Optional[str], user_id: Optional[str] = None) -> str:
    """Vérifie le jeton ; si `user_id` est fourni, il doit être celui du jeton."""
    claims = await asyncio.to_thread(verify_token, authorization)
    uid = claims["uid"]
    if user_id is not None and user_id != uid:
        raise HTTPException(status_code=403, detail="user_id différent de l'utilisateur connecté")
    return uid


def _is_admin_sync(uid: str) -> bool:
    snap = db.collection("users").document(uid).get()
    role = str((snap.to_dict() or {}).get("role") or "").strip().lower() if snap.exists else ""
    return role == "superadmin"


async def require_admin(authorization: Optional[str]) -> str:
    uid = await require_user(authorization)
    if not await asyncio.to_thread(_is_admin_sync, uid):
        raise HTTPException(status_code=403, detail="Réservé aux administrateurs")
    return uid
