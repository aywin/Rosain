# org/router.py
"""Organisations (écoles) : établissements, classes, adhésions, invitations, import CSV.

Toutes les données `organizations`, `org_*` sont gérées ici avec l'Admin SDK ;
les règles Firestore les ferment au client (« tout le reste est refusé »).

Modèle :
  organizations/{orgId}        nom, ville, créée par
  org_members/{orgId}_{uid}    orgId, userId, role (admin|teacher|student), classId
  org_classes/{classId}        orgId, name, level, teacherIds
  org_invites/{CODE}           orgId, role, classId, maxUses, uses, expiresAt, active
  groups/org_{classId}_{uid}   groupe « géré » synchronisé : classe de l'école ↔ espace de l'enseignant
  org_pending/{orgId}_{uid}    invitation nominative à un compte existant (à accepter)
"""
import asyncio
from concurrent.futures import ThreadPoolExecutor
import csv
import io
import re
import secrets
import time
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Header, HTTPException
from firebase_admin import auth as fb_auth
from google.cloud import firestore as gcf
from google.cloud.firestore_v1.base_query import FieldFilter
from pydantic import BaseModel, Field

from manager.auth_guard import verify_token
from manager.quota_manager import db

router = APIRouter(prefix="/org", tags=["Organisations"])

ROLES = {"admin", "teacher", "student"}
MAX_IMPORT_ROWS = 300
CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # sans O/0/I/1
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


# ── Utilitaires ───────────────────────────────────────────────────────────────
def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(v: Any) -> Optional[str]:
    return v.isoformat() if hasattr(v, "isoformat") else None


def _profile(uid: str) -> Dict[str, Any]:
    snap = db.collection("users").document(uid).get()
    return (snap.to_dict() or {}) if snap.exists else {}


def _global_role(uid: str) -> str:
    return str(_profile(uid).get("role") or "").strip().lower()


def _member_id(org_id: str, uid: str) -> str:
    return f"{org_id}_{uid}"


def _membership(org_id: str, uid: str) -> Optional[Dict[str, Any]]:
    snap = db.collection("org_members").document(_member_id(org_id, uid)).get()
    return snap.to_dict() if snap.exists else None


def _require_org_admin(org_id: str, uid: str) -> None:
    """Administrateur de l'établissement, ou super-administrateur."""
    if _global_role(uid) == "superadmin":
        return
    m = _membership(org_id, uid)
    if not m or m.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Réservé aux administrateurs de l'établissement")


def _get_org(org_id: str) -> Dict[str, Any]:
    snap = db.collection("organizations").document(org_id).get()
    if not snap.exists:
        raise HTTPException(status_code=404, detail="Établissement introuvable")
    return {"id": snap.id, **(snap.to_dict() or {})}


def _sync_class(org_id: str, class_id: str) -> None:
    """Maintient les groupes de l'espace enseignant en phase avec la classe de l'école.

    Un groupe « géré » (`managed`) existe pour chaque enseignant assigné à la classe ;
    ses élèves sont ceux de la classe. Idempotent : peut être rappelé à tout moment.
    """
    existing = {g.id: g for g in db.collection("groups").where(filter=FieldFilter("orgClassId", "==", class_id)).stream()}
    csnap = db.collection("org_classes").document(class_id).get()
    cls = (csnap.to_dict() or {}) if csnap.exists else None
    if not cls or cls.get("orgId") != org_id:
        for g in existing.values():
            g.reference.delete()
        return
    members = [m.to_dict() or {} for m in db.collection("org_members").where(filter=FieldFilter("orgId", "==", org_id)).stream()]
    teacher_members = {m["userId"] for m in members if m.get("role") == "teacher"}
    student_ids = sorted(m["userId"] for m in members if m.get("role") == "student" and m.get("classId") == class_id)
    teacher_ids = [t for t in (cls.get("teacherIds") or []) if t in teacher_members]
    org = db.collection("organizations").document(org_id).get().to_dict() or {}
    wanted = set()
    for t in teacher_ids:
        gid = f"org_{class_id}_{t}"
        wanted.add(gid)
        data = {"teacherId": t, "name": f'{cls.get("name", "")} · {org.get("name", "")}'.strip(" ·"), "studentIds": student_ids,
                "orgId": org_id, "orgClassId": class_id, "managed": True, "updatedAt": _now()}
        if gid not in existing:
            data["createdAt"] = _now()
        db.collection("groups").document(gid).set(data, merge=True)
    for gid, g in existing.items():
        if gid not in wanted:
            g.reference.delete()


def _sync_member_class(org_id: str, class_id: Optional[str]) -> None:
    if class_id:
        _sync_class(org_id, class_id)


def _new_code(n: int = 8) -> str:
    return "".join(secrets.choice(CODE_ALPHABET) for _ in range(n))


def _create_invite(org_id: str, role: str, class_id: Optional[str], max_uses: int, days: int, by: str) -> Dict[str, Any]:
    for _ in range(5):
        code = _new_code()
        ref = db.collection("org_invites").document(code)
        if not ref.get().exists:
            data = {
                "orgId": org_id, "role": role, "classId": class_id or None,
                "maxUses": max_uses, "uses": 0, "active": True,
                "expiresAt": _now() + timedelta(days=days), "createdBy": by, "createdAt": _now(),
            }
            ref.set(data)
            return {"code": code, **_invite_public(data)}
    raise HTTPException(status_code=500, detail="Impossible de générer un code")


def _invite_public(d: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "role": d.get("role"), "classId": d.get("classId"), "maxUses": d.get("maxUses", 0),
        "uses": d.get("uses", 0), "active": bool(d.get("active")), "expiresAt": _iso(d.get("expiresAt")),
    }


# ── Modèles ───────────────────────────────────────────────────────────────────
class CreateOrg(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    city: str = Field(default="", max_length=80)


class CreateClass(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    level: str = Field(default="", max_length=60)


class CreateInvite(BaseModel):
    role: str
    classId: Optional[str] = None
    maxUses: int = Field(default=30, ge=1, le=1000)
    days: int = Field(default=30, ge=1, le=365)


class JoinBody(BaseModel):
    code: str = Field(min_length=4, max_length=20)


class ImportBody(BaseModel):
    csv: str = Field(min_length=1, max_length=400_000)


# ── Création (super-administrateur) ───────────────────────────────────────────
def _create_org_sync(uid: str, body: CreateOrg) -> Dict[str, Any]:
    if _global_role(uid) != "superadmin":
        raise HTTPException(status_code=403, detail="Seul un super-administrateur peut créer un établissement")
    ref = db.collection("organizations").document()
    ref.set({"name": body.name.strip(), "city": body.city.strip(), "type": "school", "createdBy": uid, "createdAt": _now()})
    invite = _create_invite(ref.id, "admin", None, 1, 30, uid)
    return {"id": ref.id, "name": body.name.strip(), "adminInvite": invite}


@router.post("")
async def create_org(body: CreateOrg, authorization: Optional[str] = Header(None)):
    uid = (await asyncio.to_thread(verify_token, authorization))["uid"]
    return await asyncio.to_thread(_create_org_sync, uid, body)


# ── Mes établissements ────────────────────────────────────────────────────────
def _mine_sync(uid: str) -> Dict[str, Any]:
    out: List[Dict[str, Any]] = []
    for m in db.collection("org_members").where(filter=FieldFilter("userId", "==", uid)).stream():
        d = m.to_dict() or {}
        snap = db.collection("organizations").document(d.get("orgId", "_")).get()
        if not snap.exists:
            continue
        o = snap.to_dict() or {}
        cls = None
        if d.get("classId"):
            c = db.collection("org_classes").document(d["classId"]).get()
            cls = (c.to_dict() or {}).get("name") if c.exists else None
        out.append({"orgId": snap.id, "name": o.get("name", ""), "city": o.get("city", ""), "role": d.get("role"), "className": cls})
    if _global_role(uid) == "superadmin":
        known = {o["orgId"] for o in out}
        for s in db.collection("organizations").stream():
            if s.id not in known:
                o = s.to_dict() or {}
                out.append({"orgId": s.id, "name": o.get("name", ""), "city": o.get("city", ""), "role": "admin", "className": None})
    pending: List[Dict[str, Any]] = []
    for pdoc in db.collection("org_pending").where(filter=FieldFilter("userId", "==", uid)).stream():
        d = pdoc.to_dict() or {}
        osnap = db.collection("organizations").document(d.get("orgId", "_")).get()
        if osnap.exists:
            pending.append({"orgId": osnap.id, "name": (osnap.to_dict() or {}).get("name", ""), "role": d.get("role", "student")})
    return {"orgs": out, "pending": pending}


@router.get("/mine")
async def my_orgs(authorization: Optional[str] = Header(None)):
    uid = (await asyncio.to_thread(verify_token, authorization))["uid"]
    return await asyncio.to_thread(_mine_sync, uid)


# ── Invitations nominatives (comptes existants) ───────────────────────────────
def _answer_pending_sync(uid: str, org_id: str, accept: bool) -> Dict[str, Any]:
    ref = db.collection("org_pending").document(_member_id(org_id, uid))
    snap = ref.get()
    if not snap.exists:
        raise HTTPException(status_code=404, detail="Invitation introuvable")
    d = snap.to_dict() or {}
    ref.delete()
    if not accept:
        return {"ok": True, "accepted": False}
    org = _get_org(org_id)
    if not _membership(org_id, uid):
        db.collection("org_members").document(_member_id(org_id, uid)).set({
            "orgId": org_id, "userId": uid, "role": "student", "classId": d.get("classId"), "createdAt": _now(),
        })
        db.collection("users").document(uid).set({"id_ecole": org_id, "updatedAt": _now()}, merge=True)
        _sync_member_class(org_id, d.get("classId"))
    return {"ok": True, "accepted": True, "name": org["name"]}


@router.post("/invitations/{org_id}/accept")
async def accept_invitation(org_id: str, authorization: Optional[str] = Header(None)):
    uid = (await asyncio.to_thread(verify_token, authorization))["uid"]
    return await asyncio.to_thread(_answer_pending_sync, uid, org_id, True)


@router.post("/invitations/{org_id}/decline")
async def decline_invitation(org_id: str, authorization: Optional[str] = Header(None)):
    uid = (await asyncio.to_thread(verify_token, authorization))["uid"]
    return await asyncio.to_thread(_answer_pending_sync, uid, org_id, False)


@router.delete("/{org_id}/pending/{member_uid}")
async def cancel_pending(org_id: str, member_uid: str, authorization: Optional[str] = Header(None)):
    uid = (await asyncio.to_thread(verify_token, authorization))["uid"]

    def run():
        _require_org_admin(org_id, uid)
        db.collection("org_pending").document(_member_id(org_id, member_uid)).delete()
        return {"ok": True}

    return await asyncio.to_thread(run)


# ── Rejoindre avec un code ────────────────────────────────────────────────────
MAX_BAD_ATTEMPTS = 8
ATTEMPT_WINDOW = timedelta(minutes=10)


def _check_attempts(uid: str) -> None:
    """Freine la devinette de codes : au-delà de 8 codes invalides en 10 minutes, on bloque."""
    snap = db.collection("org_join_attempts").document(uid).get()
    d = (snap.to_dict() or {}) if snap.exists else {}
    start = d.get("windowStart")
    if start and _now() - start < ATTEMPT_WINDOW and d.get("count", 0) >= MAX_BAD_ATTEMPTS:
        raise HTTPException(status_code=429, detail="Trop de tentatives. Réessayez dans quelques minutes.")


def _bad_attempt(uid: str) -> None:
    ref = db.collection("org_join_attempts").document(uid)
    snap = ref.get()
    d = (snap.to_dict() or {}) if snap.exists else {}
    start = d.get("windowStart")
    if start and _now() - start < ATTEMPT_WINDOW:
        ref.set({"count": d.get("count", 0) + 1, "windowStart": start})
    else:
        ref.set({"count": 1, "windowStart": _now()})


def _usable(inv: Dict[str, Any]) -> bool:
    exp = inv.get("expiresAt")
    return bool(inv.get("active")) and not (exp and exp < _now()) and inv.get("uses", 0) < inv.get("maxUses", 0)


@gcf.transactional
def _consume(txn, ref) -> Dict[str, Any]:
    """Consomme une utilisation du code de façon atomique (deux personnes simultanées ne dépassent pas le plafond)."""
    snap = ref.get(transaction=txn)
    inv = (snap.to_dict() or {}) if snap.exists else {}
    if not inv or not _usable(inv):
        raise HTTPException(status_code=410, detail="Ce code n'est plus valable")
    txn.update(ref, {"uses": inv.get("uses", 0) + 1})
    return inv


def _join_sync(uid: str, code: str) -> Dict[str, Any]:
    code = code.strip().upper().replace(" ", "").replace("-", "")
    _check_attempts(uid)
    ref = db.collection("org_invites").document(code)
    snap = ref.get()
    if not snap.exists:
        _bad_attempt(uid)
        raise HTTPException(status_code=404, detail="Code invalide")
    inv = snap.to_dict() or {}
    if not _usable(inv):
        _bad_attempt(uid)
        raise HTTPException(status_code=410, detail="Ce code n'est plus valable")
    org = _get_org(inv["orgId"])

    existing = _membership(org["id"], uid)
    if existing:
        # déjà membre : on n'abaisse jamais un rôle, on ne consomme pas le code
        return {"orgId": org["id"], "name": org["name"], "role": existing.get("role"), "alreadyMember": True}

    inv = _consume(db.transaction(), ref)  # revalide et incrémente atomiquement
    role = inv["role"]
    db.collection("org_members").document(_member_id(org["id"], uid)).set({
        "orgId": org["id"], "userId": uid, "role": role, "classId": inv.get("classId"), "createdAt": _now(),
    })
    _sync_member_class(org["id"], inv.get("classId"))

    # Un élève qui rejoint comme enseignant obtient l'accès à l'espace enseignant.
    if role == "teacher" and _global_role(uid) in {"eleve", "élève", "student", ""}:
        db.collection("users").document(uid).set({"role": "teacher", "id_ecole": org["id"], "updatedAt": _now()}, merge=True)
    elif role in {"student", "teacher"}:
        db.collection("users").document(uid).set({"id_ecole": org["id"], "updatedAt": _now()}, merge=True)
    return {"orgId": org["id"], "name": org["name"], "role": role, "alreadyMember": False}


@router.post("/join")
async def join(body: JoinBody, authorization: Optional[str] = Header(None)):
    uid = (await asyncio.to_thread(verify_token, authorization))["uid"]
    return await asyncio.to_thread(_join_sync, uid, body.code)


# ── Vue d'ensemble (administrateur de l'établissement) ────────────────────────
def _chunks(items: List[str], size: int = 30):
    for i in range(0, len(items), size):
        yield items[i:i + size]


_ACTIVITY_CACHE: Dict[str, Any] = {}
_ACTIVITY_TTL = 90  # secondes : évite de relire toute l'activité à chaque action de l'administrateur


def _avg(values: List[float]) -> Optional[int]:
    return round(sum(values) / len(values)) if values else None


def _activity(student_ids: List[str]) -> Dict[str, Dict[str, Any]]:
    """Activité réelle par élève : vidéos *terminées*, exercices terminés, score moyen, dernière activité."""
    key = ",".join(sorted(student_ids))
    hit = _ACTIVITY_CACHE.get(key)
    if hit and time.time() - hit[0] < _ACTIVITY_TTL:
        return hit[1]
    out: Dict[str, Dict[str, Any]] = {sid: {"videos": 0, "exos": 0, "scores": [], "avg": None, "last": None} for sid in student_ids}

    def touch(a: Dict[str, Any], t: Any) -> None:
        if hasattr(t, "isoformat") and (a["last"] is None or t > a["last"]):
            a["last"] = t

    for ch in _chunks(student_ids):
        for d in db.collection("videoProgress").where(filter=FieldFilter("userId", "in", ch)).stream():
            x = d.to_dict() or {}
            a = out.get(x.get("userId"))
            if a is None:
                continue
            if x.get("completed") is True:
                a["videos"] += 1
            touch(a, x.get("updatedAt"))
        for d in db.collection("exerciseProgress").where(filter=FieldFilter("userId", "in", ch)).stream():
            x = d.to_dict() or {}
            a = out.get(x.get("userId"))
            if a is None or x.get("attemptType") == "first":
                continue  # on garde la dernière tentative de chaque exercice
            a["exos"] += 1
            if isinstance(x.get("scorePercent"), (int, float)):
                a["scores"].append(x["scorePercent"])
            touch(a, x.get("completedAt"))
    for a in out.values():
        a["avg"] = _avg(a.pop("scores"))
    if len(_ACTIVITY_CACHE) > 200:
        _ACTIVITY_CACHE.clear()
    _ACTIVITY_CACHE[key] = (time.time(), out)
    return out


def _overview_sync(uid: str, org_id: str) -> Dict[str, Any]:
    _require_org_admin(org_id, uid)
    org = _get_org(org_id)
    members = [m.to_dict() or {} for m in db.collection("org_members").where(filter=FieldFilter("orgId", "==", org_id)).stream()]
    classes = [{"id": c.id, **(c.to_dict() or {})} for c in db.collection("org_classes").where(filter=FieldFilter("orgId", "==", org_id)).stream()]

    uids = [m["userId"] for m in members]
    profiles: Dict[str, Dict[str, Any]] = {}
    for u in db.get_all([db.collection("users").document(x) for x in uids]):
        if u.exists:
            profiles[u.id] = u.to_dict() or {}

    students = [m for m in members if m["role"] == "student"]
    student_ids = [m["userId"] for m in students]
    activity = _activity(student_ids)
    week = _now() - timedelta(days=7)
    active7 = sum(1 for a in activity.values() if a["last"] and a["last"] >= week)

    class_names = {c["id"]: c.get("name", "") for c in classes}
    people = []
    for m in members:
        p = profiles.get(m["userId"], {})
        a = activity.get(m["userId"])
        people.append({
            "uid": m["userId"], "role": m["role"], "classId": m.get("classId"), "className": class_names.get(m.get("classId") or ""),
            "nom": p.get("nom", ""), "prenom": p.get("prenom", ""), "email": p.get("email", ""),
            "videos": a["videos"] if a else None, "exos": a["exos"] if a else None,
            "avgScore": a["avg"] if a else None, "lastActivity": _iso(a["last"]) if a else None,
        })
    people.sort(key=lambda x: (x["role"], x["nom"].lower(), x["prenom"].lower()))

    class_rows = []
    for c in classes:
        cs = [p for p in people if p["classId"] == c["id"] and p["role"] == "student"]
        class_rows.append({
            "id": c["id"], "name": c.get("name", ""), "level": c.get("level", ""), "students": len(cs),
            "teacherIds": [t for t in (c.get("teacherIds") or []) if t in {p["uid"] for p in people if p["role"] == "teacher"}],
            "videos": sum(p["videos"] or 0 for p in cs), "exos": sum(p["exos"] or 0 for p in cs),
            "avgScore": _avg([p["avgScore"] for p in cs if p["avgScore"] is not None]),
            "active7": sum(1 for p in cs if p["lastActivity"] and p["lastActivity"] >= week.isoformat()),
        })
    class_rows.sort(key=lambda r: r["name"].lower())

    invites = []
    for i in db.collection("org_invites").where(filter=FieldFilter("orgId", "==", org_id)).stream():
        d = i.to_dict() or {}
        invites.append({"code": i.id, "className": class_names.get(d.get("classId") or ""), **_invite_public(d)})

    pending = []
    for pd in db.collection("org_pending").where(filter=FieldFilter("orgId", "==", org_id)).stream():
        d = pd.to_dict() or {}
        pending.append({"uid": d.get("userId"), "email": d.get("email", ""), "className": class_names.get(d.get("classId") or ""), "createdAt": _iso(d.get("createdAt"))})

    return {
        "org": {"id": org_id, "name": org["name"], "city": org.get("city", "")},
        "totals": {
            "students": len(students), "teachers": sum(1 for m in members if m["role"] == "teacher"),
            "admins": sum(1 for m in members if m["role"] == "admin"), "classes": len(classes), "active7": active7,
            "videos": sum(a["videos"] for a in activity.values()), "exos": sum(a["exos"] for a in activity.values()),
            "avgScore": _avg([a["avg"] for a in activity.values() if a["avg"] is not None]),
        },
        "classes": class_rows, "people": people, "invites": invites, "pending": pending,
    }


@router.get("/{org_id}/overview")
async def overview(org_id: str, authorization: Optional[str] = Header(None)):
    uid = (await asyncio.to_thread(verify_token, authorization))["uid"]
    return await asyncio.to_thread(_overview_sync, uid, org_id)


# ── Classes ───────────────────────────────────────────────────────────────────
def _find_or_create_class(org_id: str, name: str, level: str = "") -> str:
    name = name.strip()
    for c in db.collection("org_classes").where(filter=FieldFilter("orgId", "==", org_id)).stream():
        if str((c.to_dict() or {}).get("name", "")).strip().lower() == name.lower():
            return c.id
    ref = db.collection("org_classes").document()
    ref.set({"orgId": org_id, "name": name, "level": level.strip(), "createdAt": _now()})
    return ref.id


@router.post("/{org_id}/classes")
async def add_class(org_id: str, body: CreateClass, authorization: Optional[str] = Header(None)):
    uid = (await asyncio.to_thread(verify_token, authorization))["uid"]

    def run():
        _require_org_admin(org_id, uid)
        return {"id": _find_or_create_class(org_id, body.name, body.level)}

    return await asyncio.to_thread(run)


@router.delete("/{org_id}/classes/{class_id}")
async def delete_class(org_id: str, class_id: str, authorization: Optional[str] = Header(None)):
    uid = (await asyncio.to_thread(verify_token, authorization))["uid"]

    def run():
        _require_org_admin(org_id, uid)
        ref = db.collection("org_classes").document(class_id)
        snap = ref.get()
        if not snap.exists or (snap.to_dict() or {}).get("orgId") != org_id:
            raise HTTPException(status_code=404, detail="Classe introuvable")
        for m in db.collection("org_members").where(filter=FieldFilter("classId", "==", class_id)).stream():
            m.reference.update({"classId": None})
        ref.delete()
        _sync_class(org_id, class_id)  # classe supprimée : retire les groupes gérés
        return {"ok": True}

    return await asyncio.to_thread(run)


@router.post("/{org_id}/members/{member_uid}/class")
async def move_member(org_id: str, member_uid: str, body: Dict[str, Any], authorization: Optional[str] = Header(None)):
    uid = (await asyncio.to_thread(verify_token, authorization))["uid"]

    def run():
        _require_org_admin(org_id, uid)
        m = _membership(org_id, member_uid)
        if not m:
            raise HTTPException(status_code=404, detail="Membre introuvable")
        cid = body.get("classId") or None
        if cid:
            c = db.collection("org_classes").document(cid).get()
            if not c.exists or (c.to_dict() or {}).get("orgId") != org_id:
                raise HTTPException(status_code=404, detail="Classe introuvable")
        db.collection("org_members").document(_member_id(org_id, member_uid)).update({"classId": cid})
        _sync_member_class(org_id, m.get("classId"))
        _sync_member_class(org_id, cid)
        return {"ok": True}

    return await asyncio.to_thread(run)


@router.delete("/{org_id}/members/{member_uid}")
async def remove_member(org_id: str, member_uid: str, authorization: Optional[str] = Header(None)):
    uid = (await asyncio.to_thread(verify_token, authorization))["uid"]

    def run():
        _require_org_admin(org_id, uid)
        m = _membership(org_id, member_uid)
        if not m:
            raise HTTPException(status_code=404, detail="Membre introuvable")
        if m.get("role") == "admin":
            admins = [x for x in db.collection("org_members").where(filter=FieldFilter("orgId", "==", org_id)).stream() if (x.to_dict() or {}).get("role") == "admin"]
            if len(admins) <= 1:
                raise HTTPException(status_code=400, detail="Impossible de retirer le dernier administrateur")
        db.collection("org_members").document(_member_id(org_id, member_uid)).delete()
        if m.get("role") == "teacher":
            for c in db.collection("org_classes").where(filter=FieldFilter("orgId", "==", org_id)).stream():
                if member_uid in ((c.to_dict() or {}).get("teacherIds") or []):
                    c.reference.update({"teacherIds": [t for t in c.to_dict()["teacherIds"] if t != member_uid]})
                    _sync_class(org_id, c.id)
        else:
            _sync_member_class(org_id, m.get("classId"))
        return {"ok": True}

    return await asyncio.to_thread(run)


class AssignTeacher(BaseModel):
    uid: str
    assign: bool = True


@router.post("/{org_id}/classes/{class_id}/teachers")
async def assign_teacher(org_id: str, class_id: str, body: AssignTeacher, authorization: Optional[str] = Header(None)):
    uid = (await asyncio.to_thread(verify_token, authorization))["uid"]

    def run():
        _require_org_admin(org_id, uid)
        ref = db.collection("org_classes").document(class_id)
        snap = ref.get()
        if not snap.exists or (snap.to_dict() or {}).get("orgId") != org_id:
            raise HTTPException(status_code=404, detail="Classe introuvable")
        m = _membership(org_id, body.uid)
        if body.assign and (not m or m.get("role") != "teacher"):
            raise HTTPException(status_code=400, detail="Cette personne n'est pas enseignante de l'établissement")
        current = list((snap.to_dict() or {}).get("teacherIds") or [])
        updated = sorted(set(current) | {body.uid}) if body.assign else [t for t in current if t != body.uid]
        ref.update({"teacherIds": updated})
        _sync_class(org_id, class_id)
        return {"ok": True, "teacherIds": updated}

    return await asyncio.to_thread(run)


# ── Invitations ───────────────────────────────────────────────────────────────
@router.post("/{org_id}/invites")
async def new_invite(org_id: str, body: CreateInvite, authorization: Optional[str] = Header(None)):
    uid = (await asyncio.to_thread(verify_token, authorization))["uid"]

    def run():
        _require_org_admin(org_id, uid)
        if body.role not in ROLES:
            raise HTTPException(status_code=400, detail="Rôle invalide")
        if body.classId:
            c = db.collection("org_classes").document(body.classId).get()
            if not c.exists or (c.to_dict() or {}).get("orgId") != org_id:
                raise HTTPException(status_code=404, detail="Classe introuvable")
        return _create_invite(org_id, body.role, body.classId if body.role == "student" else None, body.maxUses, body.days, uid)

    return await asyncio.to_thread(run)


@router.delete("/{org_id}/invites/{code}")
async def revoke_invite(org_id: str, code: str, authorization: Optional[str] = Header(None)):
    uid = (await asyncio.to_thread(verify_token, authorization))["uid"]

    def run():
        _require_org_admin(org_id, uid)
        ref = db.collection("org_invites").document(code.upper())
        snap = ref.get()
        if not snap.exists or (snap.to_dict() or {}).get("orgId") != org_id:
            raise HTTPException(status_code=404, detail="Code introuvable")
        ref.update({"active": False})
        return {"ok": True}

    return await asyncio.to_thread(run)


# ── Import CSV d'élèves ───────────────────────────────────────────────────────
HEADERS = {
    "nom": {"nom", "name", "lastname", "last_name", "surname"},
    "prenom": {"prenom", "prénom", "firstname", "first_name"},
    "email": {"email", "e-mail", "mail", "courriel"},
    "classe": {"classe", "class", "groupe"},
}


def _temp_password() -> str:
    return "".join(secrets.choice(CODE_ALPHABET.lower() + CODE_ALPHABET) for _ in range(10))


def _parse_csv(text: str) -> List[Dict[str, str]]:
    text = text.lstrip("\ufeff")
    sample = text[:2000]
    delim = ";" if sample.count(";") > sample.count(",") else ","
    rows = list(csv.reader(io.StringIO(text), delimiter=delim))
    rows = [r for r in rows if any(c.strip() for c in r)]
    if not rows:
        raise HTTPException(status_code=400, detail="Fichier vide")
    head = [c.strip().lower() for c in rows[0]]
    idx: Dict[str, int] = {}
    for key, names in HEADERS.items():
        for i, h in enumerate(head):
            if h in names:
                idx[key] = i
                break
    if "email" not in idx or "nom" not in idx:
        raise HTTPException(status_code=400, detail="Colonnes requises : nom, prenom, email (et classe, facultatif)")
    out = []
    for r in rows[1:]:
        g = lambda k: (r[idx[k]].strip() if k in idx and idx[k] < len(r) else "")
        out.append({"nom": g("nom"), "prenom": g("prenom"), "email": g("email").lower(), "classe": g("classe")})
    return out


def _import_sync(uid: str, org_id: str, text: str) -> Dict[str, Any]:
    _require_org_admin(org_id, uid)
    rows = _parse_csv(text)
    if len(rows) > MAX_IMPORT_ROWS:
        raise HTTPException(status_code=400, detail=f"Maximum {MAX_IMPORT_ROWS} lignes par import")

    # Classes d'abord (peu nombreuses, évite les doublons en parallèle)
    class_cache: Dict[str, str] = {}
    for r in rows:
        key = r["classe"].lower()
        if key and key not in class_cache:
            class_cache[key] = _find_or_create_class(org_id, r["classe"])

    seen = set()
    jobs: List[Any] = []  # (base, row) à traiter, ou résultat déjà tranché
    for i, r in enumerate(rows, start=2):
        base = {"ligne": str(i), "nom": r["nom"], "prenom": r["prenom"], "email": r["email"], "classe": r["classe"], "motdepasse": ""}
        if not EMAIL_RE.match(r["email"]) or not r["nom"]:
            jobs.append({**base, "statut": "erreur", "detail": "nom ou email invalide"})
        elif r["email"] in seen:
            jobs.append({**base, "statut": "erreur", "detail": "doublon dans le fichier"})
        else:
            seen.add(r["email"])
            jobs.append((base, r))

    def process(job):
        if isinstance(job, dict):
            return job
        base, r = job
        class_id = class_cache.get(r["classe"].lower()) if r["classe"] else None
        try:
            try:
                user = fb_auth.get_user_by_email(r["email"])
                # Compte déjà existant : jamais rattaché d'office, la personne doit accepter.
                if _membership(org_id, user.uid):
                    return {**base, "statut": "ignore", "detail": "déjà membre de l'établissement"}
                db.collection("org_pending").document(_member_id(org_id, user.uid)).set({
                    "orgId": org_id, "userId": user.uid, "role": "student", "classId": class_id,
                    "email": r["email"], "invitedBy": uid, "createdAt": _now(),
                })
                return {**base, "statut": "invite", "detail": "invitation envoyée au compte existant"}
            except fb_auth.UserNotFoundError:
                pwd = _temp_password()
                user = fb_auth.create_user(email=r["email"], password=pwd, display_name=f'{r["prenom"]} {r["nom"]}'.strip())
                db.collection("users").document(user.uid).set({
                    "nom": r["nom"], "prenom": r["prenom"], "email": r["email"], "role": "eleve",
                    "plan": "gratuit", "statut_paiement": False, "id_ecole": org_id, "linkedStudents": [],
                    "pendingChildrenEmails": [], "createdAt": _now(), "updatedAt": _now(), "createdByOrg": org_id,
                }, merge=True)
                db.collection("org_members").document(_member_id(org_id, user.uid)).set({
                    "orgId": org_id, "userId": user.uid, "role": "student", "classId": class_id, "createdAt": _now(),
                })
                return {**base, "motdepasse": pwd, "statut": "cree", "detail": ""}
        except Exception as e:  # une ligne en échec ne bloque pas les autres
            return {**base, "statut": "erreur", "detail": str(e)[:120]}

    with ThreadPoolExecutor(max_workers=12) as pool:
        results: List[Dict[str, str]] = list(pool.map(process, jobs))
    for cid in set(class_cache.values()):
        _sync_class(org_id, cid)
    summary = {k: sum(1 for x in results if x["statut"] == k) for k in ("cree", "invite", "ignore", "erreur")}
    return {"summary": summary, "rows": results}


@router.post("/{org_id}/import")
async def import_students(org_id: str, body: ImportBody, authorization: Optional[str] = Header(None)):
    uid = (await asyncio.to_thread(verify_token, authorization))["uid"]
    return await asyncio.to_thread(_import_sync, uid, org_id, body.csv)
