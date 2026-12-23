# backend/content/programs.py
"""Programmes : niveau + matière → modules → chapitres (les « cours » existants).

Hiérarchie sans migration lourde :
  - un programme est le couple (level_id, subject_id) ;
  - `modules/{id}` : {level_id, subject_id, title, description, order} ;
  - chaque cours (chapitre) peut porter `module_id` ; sans module, il apparaît dans
    « Autres chapitres ».

Lecture publique (titres et nombres seulement, jamais de lien vidéo). Si l'appelant est
connecté, la progression par chapitre est ajoutée.
"""
import asyncio
import time
from typing import Any, Dict, List, Optional, Tuple

from fastapi import APIRouter, Header, HTTPException
from google.cloud.firestore_v1.base_query import FieldFilter

from manager import auth_guard
from manager.quota_manager import db

router = APIRouter(prefix="/content/programs", tags=["Programmes"])

_CACHE: Dict[str, Any] = {"at": 0.0, "data": None}
TTL = 60.0


def clear_cache() -> None:
    _CACHE["at"] = 0.0


def _is_free(course_id: str, course: Dict[str, Any]) -> bool:
    import sys
    return sys.modules["content.router"].is_free(course_id, course)


def _catalog() -> Dict[str, Any]:
    """Structure complète (mise en cache 60 s) : niveaux, matières, modules, chapitres et contenus."""
    if _CACHE["data"] is not None and time.time() - _CACHE["at"] < TTL:
        return _CACHE["data"]
    levels = {d.id: (d.to_dict() or {}) for d in db.collection("levels").stream()}
    subjects = {d.id: (d.to_dict() or {}) for d in db.collection("subjects").stream()}
    modules = {d.id: (d.to_dict() or {}) for d in db.collection("modules").stream()}
    courses = {d.id: (d.to_dict() or {}) for d in db.collection("courses").stream()}
    video_course: Dict[str, str] = {}
    exo_course: Dict[str, str] = {}
    for v in db.collection("videos").select(["courseId"]).stream():
        video_course[v.id] = (v.to_dict() or {}).get("courseId", "")
    for x in db.collection("app_exercises").select(["courseId"]).stream():
        exo_course[x.id] = (x.to_dict() or {}).get("courseId", "")
    counts: Dict[str, Dict[str, int]] = {cid: {"videos": 0, "exos": 0} for cid in courses}
    for cid in video_course.values():
        if cid in counts:
            counts[cid]["videos"] += 1
    for cid in exo_course.values():
        if cid in counts:
            counts[cid]["exos"] += 1
    data = {"levels": levels, "subjects": subjects, "modules": modules, "courses": courses,
            "counts": counts, "video_course": video_course, "exo_course": exo_course}
    _CACHE.update(at=time.time(), data=data)
    return data


def _name(d: Dict[str, Any]) -> str:
    return str(d.get("name") or "").strip()


def _chapter(cid: str, c: Dict[str, Any], counts: Dict[str, int]) -> Dict[str, Any]:
    return {
        "id": cid, "title": str(c.get("title") or "").strip(), "description": c.get("description") or "",
        "order": c.get("order") or 0, "img": c.get("img") or "",
        "access": "free" if _is_free(cid, c) else "premium",
        "videos": counts.get("videos", 0), "exos": counts.get("exos", 0),
        "available": counts.get("videos", 0) + counts.get("exos", 0) > 0,
    }


def _progress(uid: str, cat: Dict[str, Any]) -> Tuple[Dict[str, Dict[str, int]], set]:
    """Vidéos terminées et exercices faits par chapitre, et chapitres où l'élève est inscrit."""
    done: Dict[str, Dict[str, int]] = {}
    for d in db.collection("videoProgress").where(filter=FieldFilter("userId", "==", uid)).stream():
        v = d.to_dict() or {}
        if v.get("completed") is True:
            cid = v.get("courseId") or cat["video_course"].get(v.get("videoId", ""), "")
            done.setdefault(cid, {"videos": 0, "exos": 0})["videos"] += 1
    seen = set()
    for d in db.collection("exerciseProgress").where(filter=FieldFilter("userId", "==", uid)).stream():
        x = d.to_dict() or {}
        exo = x.get("exoId", "")
        if exo in seen or d.id.endswith("_first"):
            continue
        seen.add(exo)
        cid = x.get("courseId") or cat["exo_course"].get(exo, "")
        done.setdefault(cid, {"videos": 0, "exos": 0})["exos"] += 1
    enrolled = {(e.to_dict() or {}).get("id_course") for e in
                db.collection("enrollments").where(filter=FieldFilter("id_user", "==", uid)).stream()}
    return done, enrolled


def _optional_uid(authorization: Optional[str]) -> Optional[str]:
    if not authorization:
        return None
    try:
        return auth_guard.verify_token(authorization)["uid"]
    except HTTPException:
        return None


def _list_sync() -> Dict[str, Any]:
    cat = _catalog()
    groups: Dict[Tuple[str, str], List[str]] = {}
    for cid, c in cat["courses"].items():
        groups.setdefault((c.get("level_id") or "", c.get("subject_id") or ""), []).append(cid)
    programs = []
    for (lid, sid), cids in groups.items():
        if lid not in cat["levels"] or sid not in cat["subjects"]:
            continue
        available = [cid for cid in cids if sum(cat["counts"][cid].values()) > 0]
        programs.append({
            "level_id": lid, "subject_id": sid,
            "level": _name(cat["levels"][lid]), "subject": _name(cat["subjects"][sid]),
            "chapters": len(cids), "available": len(available),
            "videos": sum(cat["counts"][c]["videos"] for c in cids),
            "modules": sum(1 for m in cat["modules"].values() if m.get("level_id") == lid and m.get("subject_id") == sid),
        })
    programs.sort(key=lambda p: (p["level"], p["subject"]))
    chapters = {cid: {**cat["counts"][cid], "available": sum(cat["counts"][cid].values()) > 0} for cid in cat["courses"]}
    return {"programs": programs, "chapters": chapters}


@router.get("")
async def list_programs():
    """Programmes disponibles et contenu de chaque chapitre (pour le catalogue)."""
    return await asyncio.to_thread(_list_sync)


def _program_sync(level_id: str, subject_id: str, uid: Optional[str]) -> Dict[str, Any]:
    cat = _catalog()
    if level_id not in cat["levels"] or subject_id not in cat["subjects"]:
        raise HTTPException(status_code=404, detail="Programme introuvable")
    chapters = {cid: c for cid, c in cat["courses"].items()
                if c.get("level_id") == level_id and c.get("subject_id") == subject_id}
    if not chapters:
        raise HTTPException(status_code=404, detail="Programme introuvable")
    done, enrolled = _progress(uid, cat) if uid else ({}, set())

    def chap(cid: str) -> Dict[str, Any]:
        item = _chapter(cid, chapters[cid], cat["counts"][cid])
        if uid:
            d = done.get(cid, {"videos": 0, "exos": 0})
            item["done"] = {"videos": min(d["videos"], item["videos"]), "exos": min(d["exos"], item["exos"])}
            item["enrolled"] = cid in enrolled
        return item

    mods = sorted(((mid, m) for mid, m in cat["modules"].items()
                   if m.get("level_id") == level_id and m.get("subject_id") == subject_id),
                  key=lambda x: (x[1].get("order") or 0, x[1].get("title") or ""))
    placed = set()
    modules = []
    for mid, m in mods:
        ids = sorted((cid for cid, c in chapters.items() if c.get("module_id") == mid),
                     key=lambda cid: (chapters[cid].get("order") or 0, cid))
        placed.update(ids)
        modules.append({"id": mid, "title": m.get("title") or "", "description": m.get("description") or "",
                        "order": m.get("order") or 0, "chapters": [chap(cid) for cid in ids]})
    rest = sorted((cid for cid in chapters if cid not in placed), key=lambda cid: (chapters[cid].get("order") or 0, cid))
    others = [chap(cid) for cid in rest]
    all_items = [c for m in modules for c in m["chapters"]] + others
    return {
        "level": {"id": level_id, "name": _name(cat["levels"][level_id])},
        "subject": {"id": subject_id, "name": _name(cat["subjects"][subject_id])},
        "modules": modules,
        "others": others,
        "totals": {
            "chapters": len(chapters),
            "available": sum(1 for c in all_items if c["available"]),
            "videos": sum(c["videos"] for c in all_items),
            "exos": sum(c["exos"] for c in all_items),
            **({"done_videos": sum(c["done"]["videos"] for c in all_items),
                "done_exos": sum(c["done"]["exos"] for c in all_items)} if uid else {}),
        },
    }


def _chapter_context_sync(course_id: str) -> Dict[str, Any]:
    cat = _catalog()
    c = cat["courses"].get(course_id)
    if c is None:
        raise HTTPException(status_code=404, detail="Chapitre introuvable")
    lid, sid = c.get("level_id") or "", c.get("subject_id") or ""
    prog = _program_sync(lid, sid, None) if lid in cat["levels"] and sid in cat["subjects"] else None
    if prog is None:
        return {"title": str(c.get("title") or "").strip(), "description": c.get("description") or "",
                "program": None, "module": None, "prev": None, "next": None}
    ordered = [(m, ch) for m in prog["modules"] for ch in m["chapters"]] + [(None, ch) for ch in prog["others"]]
    idx = next(i for i, (_, ch) in enumerate(ordered) if ch["id"] == course_id)
    mod = ordered[idx][0]
    # Voisins : on saute les chapitres encore vides (inutile d'y envoyer l'élève).
    def neighbour(step: int) -> Optional[Dict[str, Any]]:
        i = idx + step
        while 0 <= i < len(ordered):
            ch = ordered[i][1]
            if ch["available"]:
                return {"id": ch["id"], "title": ch["title"], "access": ch["access"],
                        "module": ordered[i][0]["title"] if ordered[i][0] else None}
            i += step
        return None
    return {
        "title": str(c.get("title") or "").strip(), "description": c.get("description") or "",
        "program": {"level_id": lid, "subject_id": sid, "level": prog["level"]["name"], "subject": prog["subject"]["name"]},
        "module": {"id": mod["id"], "title": mod["title"]} if mod else None,
        "position": idx + 1, "count": len(ordered),
        "prev": neighbour(-1), "next": neighbour(1),
    }


# Déclarée avant la route générique : « chapter » n'est jamais un identifiant de niveau.
@router.get("/chapter/{course_id}")
async def chapter_context(course_id: str):
    """Programme, module et chapitres voisins d'un chapitre (fil d'Ariane, navigation)."""
    return await asyncio.to_thread(_chapter_context_sync, course_id)


@router.get("/{level_id}/{subject_id}")
async def get_program(level_id: str, subject_id: str, authorization: Optional[str] = Header(None)):
    uid = await asyncio.to_thread(_optional_uid, authorization)
    return await asyncio.to_thread(_program_sync, level_id, subject_id, uid)
