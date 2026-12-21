# directory/router.py
"""Annuaire des utilisateurs, avec contrôle d'accès côté serveur.

Les règles Firestore interdisent à un utilisateur de lire le profil d'un autre.
Les pages parent / enseignant / élève qui ont besoin du nom d'une personne liée
passent donc par ces endpoints : le backend vérifie le jeton Firebase de
l'appelant puis ne renvoie que les profils auxquels il a droit, avec le minimum
de champs (nom, prénom, email).
"""
import asyncio
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Set

from fastapi import APIRouter, Header, HTTPException
from firebase_admin import auth as fb_auth
from google.cloud.firestore_v1.base_query import FieldFilter
from pydantic import BaseModel, Field

from manager.quota_manager import db  # client Firestore (Admin SDK)

router = APIRouter(prefix="/directory", tags=["Directory"])

MAX_IDS = 60
MAX_EMAILS = 30
TEACHER_ROLES = {"tuteur", "tuteur/prof", "teacher"}


# ── Authentification ──────────────────────────────────────────────────────────
def _verify(authorization: Optional[str]) -> Dict[str, Any]:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Jeton d'authentification manquant")
    try:
        return fb_auth.verify_id_token(authorization.split(" ", 1)[1].strip())
    except Exception:
        raise HTTPException(status_code=401, detail="Jeton d'authentification invalide")


def _role(profile: Dict[str, Any]) -> str:
    return str(profile.get("role") or "").strip().lower()


def _chunks(items: List[str], size: int = 30):
    for i in range(0, len(items), size):
        yield items[i:i + size]


def _public(uid: str, data: Dict[str, Any]) -> Dict[str, Any]:
    last = data.get("lastLogin")
    if hasattr(last, "isoformat"):
        last = last.isoformat()
    else:
        last = None
    return {
        "uid": uid,
        "nom": data.get("nom") or "",
        "prenom": data.get("prenom") or "",
        "email": data.get("email") or "",
        "lastLogin": last,
    }


# ── Qui a le droit de voir qui ────────────────────────────────────────────────
def _allowed_ids(uid: str, profile: Dict[str, Any], wanted: Set[str]) -> Set[str]:
    """Sous-ensemble de `wanted` que l'appelant a le droit de consulter."""
    role = _role(profile)
    if role == "superadmin":
        return set(wanted)

    allowed: Set[str] = set()
    if uid in wanted:
        allowed.add(uid)

    # Parent / tuteur : ses enfants liés
    linked = set(profile.get("linkedStudents") or [])
    allowed |= wanted & linked

    # … et les enfants d'une demande de liaison qui le concerne
    if role in TEACHER_ROLES or role == "parent":
        for d in db.collection("linkRequests").where(filter=FieldFilter("parentId", "==", uid)).stream():
            cid = (d.to_dict() or {}).get("childId")
            if cid in wanted:
                allowed.add(cid)

    # Enseignant : élèves de ses groupes
    if role in TEACHER_ROLES:
        for g in db.collection("groups").where(filter=FieldFilter("teacherId", "==", uid)).stream():
            allowed |= wanted & set((g.to_dict() or {}).get("studentIds") or [])

    # Élève : enseignants de ses groupes ou de ses devoirs
    remaining = wanted - allowed
    if remaining:
        for g in db.collection("groups").where(filter=FieldFilter("studentIds", "array_contains", uid)).stream():
            tid = (g.to_dict() or {}).get("teacherId")
            if tid in remaining:
                allowed.add(tid)
        for a in db.collection("assignments").where(filter=FieldFilter("studentIds", "array_contains", uid)).stream():
            tid = (a.to_dict() or {}).get("teacherId")
            if tid in remaining:
                allowed.add(tid)
    return allowed


# ── Endpoints ─────────────────────────────────────────────────────────────────
class LookupRequest(BaseModel):
    ids: List[str] = Field(default_factory=list)
    emails: List[str] = Field(default_factory=list)


def _lookup_sync(caller: Dict[str, Any], body: LookupRequest) -> List[Dict[str, Any]]:
    uid = caller["uid"]
    snap = db.collection("users").document(uid).get()
    profile = snap.to_dict() or {} if snap.exists else {}
    role = _role(profile)
    found: Dict[str, Dict[str, Any]] = {}

    ids = list({i for i in body.ids if i})[:MAX_IDS]
    if ids:
        for i in _allowed_ids(uid, profile, set(ids)):
            doc = db.collection("users").document(i).get()
            if doc.exists:
                found[i] = _public(i, doc.to_dict() or {})

    # Recherche par email exact : réservée aux parents, enseignants et admins,
    # et limitée aux comptes élèves (pas d'énumération des autres comptes).
    emails = list({e.strip().lower() for e in body.emails if e and e.strip()})[:MAX_EMAILS]
    if emails:
        if not (role in TEACHER_ROLES or role in {"parent", "superadmin"}):
            raise HTTPException(status_code=403, detail="Recherche par email non autorisée")
        for chunk in _chunks(emails):
            for d in db.collection("users").where(filter=FieldFilter("email", "in", chunk)).stream():
                data = d.to_dict() or {}
                if role == "superadmin" or _role(data) in {"eleve", "élève", "student"}:
                    found[d.id] = _public(d.id, data)
    return list(found.values())


@router.post("/users")
async def lookup_users(body: LookupRequest, authorization: Optional[str] = Header(None)):
    caller = await asyncio.to_thread(_verify, authorization)
    users = await asyncio.to_thread(_lookup_sync, caller, body)
    return {"users": users}


def _ensure_links_sync(caller: Dict[str, Any]) -> int:
    """Crée les demandes de liaison pour les parents qui attendaient cet élève.

    L'email vient du jeton vérifié, pas du client : impossible d'usurper un email.
    """
    child_id = caller["uid"]
    email = str(caller.get("email") or "").strip().lower()
    if not email:
        return 0
    created = 0
    parents = db.collection("users").where(
        filter=FieldFilter("pendingChildrenEmails", "array_contains", email)
    ).stream()
    for p in parents:
        existing = (
            db.collection("linkRequests")
            .where(filter=FieldFilter("parentId", "==", p.id))
            .where(filter=FieldFilter("childId", "==", child_id))
            .limit(1)
            .stream()
        )
        if any(True for _ in existing):
            continue
        db.collection("linkRequests").add({
            "parentId": p.id,
            "childId": child_id,
            "childEmail": email,
            "childName": "",
            "status": "pending",
            "createdAt": datetime.now(timezone.utc),
        })
        created += 1
    return created


@router.post("/link-requests/ensure")
async def ensure_link_requests(authorization: Optional[str] = Header(None)):
    caller = await asyncio.to_thread(_verify, authorization)
    created = await asyncio.to_thread(_ensure_links_sync, caller)
    return {"created": created}


# ── Devoirs d'un élève ────────────────────────────────────────────────────────
def _jsonable(value: Any) -> Any:
    """Convertit les types Firestore (dates, etc.) en JSON."""
    if hasattr(value, "isoformat"):
        return value.isoformat()
    if isinstance(value, dict):
        return {k: _jsonable(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_jsonable(v) for v in value]
    return value


def _student_assignments_sync(caller: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Devoirs destinés à l'élève : via ses groupes ou assignés individuellement."""
    uid = caller["uid"]
    group_ids = [
        g.id
        for g in db.collection("groups").where(filter=FieldFilter("studentIds", "array_contains", uid)).stream()
    ]
    found: Dict[str, Dict[str, Any]] = {}

    def add(doc) -> None:
        if doc.id not in found:
            found[doc.id] = {"id": doc.id, **_jsonable(doc.to_dict() or {})}

    for chunk in _chunks(group_ids, 30):
        for d in db.collection("assignments").where(filter=FieldFilter("groupId", "in", chunk)).stream():
            add(d)
    for chunk in _chunks(group_ids, 10):
        for d in db.collection("assignments").where(filter=FieldFilter("groupIds", "array_contains_any", chunk)).stream():
            add(d)
    for d in db.collection("assignments").where(filter=FieldFilter("studentIds", "array_contains", uid)).stream():
        add(d)
    return list(found.values())


@router.get("/assignments/mine")
async def my_assignments(authorization: Optional[str] = Header(None)):
    caller = await asyncio.to_thread(_verify, authorization)
    assignments = await asyncio.to_thread(_student_assignments_sync, caller)
    return {"assignments": assignments}
