"""Tests d'intégration des établissements.

Ils utilisent le vrai projet Firebase (Admin SDK) : à ne lancer qu'à la demande,
    ROSAINE_E2E=1 python -m pytest tests -q
Tout ce qu'ils créent est préfixé `zz-e2e-` et supprimé à la fin.
"""
import os
import sys
import uuid

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

if os.getenv("ROSAINE_E2E") != "1":
    collect_ignore_glob = ["test_*.py"]


@pytest.fixture(scope="session")
def env():
    from fastapi.testclient import TestClient
    from firebase_admin import auth as fb_auth
    from main import app
    orgrouter = sys.modules["org.router"]  # `org.router` est masqué par l'APIRouter exporté
    from manager.quota_manager import db

    # Jetons simplifiés pour les tests : « Bearer test:<uid> » (pas de vrai jeton Firebase).
    def fake_verify(authorization):
        if not authorization or not authorization.startswith("Bearer test:"):
            from fastapi import HTTPException
            raise HTTPException(status_code=401, detail="Jeton manquant")
        return {"uid": authorization.split("test:", 1)[1]}

    orgrouter.verify_token = fake_verify
    created_users, org_ids, extra_docs = [], [], []

    class Env:
        client = TestClient(app)
        firestore = db
        orgs = org_ids
        docs = extra_docs  # (collection, id) à supprimer en fin de session

        @staticmethod
        def user(role: str, name: str = "T") -> str:
            uid = f"zz-e2e-{uuid.uuid4().hex[:10]}"
            db.collection("users").document(uid).set({
                "nom": name, "prenom": "Test", "email": f"{uid}@example.com", "role": role,
                "plan": "gratuit", "statut_paiement": False, "linkedStudents": [],
            })
            created_users.append(uid)
            return uid

        @staticmethod
        def h(uid: str):
            return {"Authorization": f"Bearer test:{uid}"}

    yield Env

    # Nettoyage
    for coll, did in extra_docs:
        db.collection(coll).document(did).delete()
    for uid in set(created_users):
        for coll in ("enrollments", "quizResponses", "exerciseProgress", "videoProgress"):
            for field in ("id_user", "userId"):
                for d in db.collection(coll).where(field, "==", uid).stream():
                    d.reference.delete()
    for u in fb_auth.list_users().iterate_all():
        if u.email and u.email.startswith("zz-e2e-"):
            fb_auth.delete_user(u.uid)
            created_users.append(u.uid)
    for uid in set(created_users):
        db.collection("users").document(uid).delete()
        db.collection("org_join_attempts").document(uid).delete()
    for coll, field in (("org_members", "orgId"), ("org_classes", "orgId"), ("org_invites", "orgId"), ("org_pending", "orgId"), ("groups", "orgId")):
        for oid in org_ids:
            for d in db.collection(coll).where(field, "==", oid).stream():
                d.reference.delete()
    for oid in org_ids:
        db.collection("organizations").document(oid).delete()
    for uid in set(created_users):
        for coll in ("videoProgress", "exerciseProgress"):
            for d in db.collection(coll).where("userId", "==", uid).stream():
                d.reference.delete()
