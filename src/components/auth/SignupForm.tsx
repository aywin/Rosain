"use client";
import { useState } from "react";
import { ensureLinkRequests } from "@/helpers/directoryApi";
import { useRouter } from "next/navigation";
import { auth, db } from "@/firebase";
import { createUserWithEmailAndPassword } from "firebase/auth";
import {
  setDoc,
  doc,
  collection,
  query,
  where,
  getDocs,
  addDoc,
  serverTimestamp,
} from "firebase/firestore";

export default function SignupForm() {
  const router = useRouter();

  const initialPlan = "gratuit";
  const DEFAULT_LIMITS = {
    gratuit: { exo_assistant: 5, video_assistant: 10, image_upload: 0 },
    eleve: { exo_assistant: 150, video_assistant: 75, image_upload: 10 },
    famille: { exo_assistant: 200, video_assistant: 100, image_upload: 20 },
  };

  const [form, setForm] = useState({
    nom: "",
    prenom: "",
    email: "",
    password: "",
    role: "eleve",
  });
  const [childrenEmails, setChildrenEmails] = useState<string[]>([]);
  const [error, setError] = useState("");

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const addChildEmail = () => setChildrenEmails([...childrenEmails, ""]);
  const handleChildEmailChange = (index: number, value: string) => {
    const newEmails = [...childrenEmails];
    newEmails[index] = value;
    setChildrenEmails(newEmails);
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      const userCred = await createUserWithEmailAndPassword(
        auth,
        form.email,
        form.password
      );
      const userId = userCred.user.uid;
      const emailLower = form.email.toLowerCase();

      // 1️⃣ Créer le document utilisateur
      await setDoc(doc(db, "users", userId), {
        nom: form.nom,
        prenom: form.prenom,
        email: emailLower,
        role: form.role,
        plan: initialPlan,
        statut_paiement: false,
        id_ecole: null,
        linkedStudents: [],
        pendingChildrenEmails: form.role === "parent" ? childrenEmails.map((e) => e.trim().toLowerCase()).filter(Boolean) : [],
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      // 2️⃣ Le document quota est créé par le backend à la première utilisation
      //    (les règles Firestore interdisent au client d'écrire ses propres limites).

      // 3️⃣ Si l'élève s'inscrit, vérifier si un parent l'attend
      if (form.role === "eleve") {
        // Sans attendre : le backend peut mettre quelques secondes à démarrer
        void createLinkRequestsIfNeeded(userId, emailLower);
      }

      // Chacun arrive dans son espace : catalogue pour l'élève, tableau de bord sinon.
      router.push(form.role === "tuteur" ? "/teacher" : form.role === "parent" ? "/parent" : "/courses");
    } catch (err: any) {
      const messages: Record<string, string> = {
        "auth/email-already-in-use": "Cet email est déjà enregistré. Veuillez vous connecter.",
        "auth/invalid-email": "L'adresse email n'est pas valide.",
        "auth/weak-password": "Le mot de passe est trop faible.",
        "auth/operation-not-allowed": "L'inscription par email/mot de passe n'est pas activée.",
      };
      setError(messages[err.code] || err.message);
    }
  };

  return (
    <form
      className="card mx-auto my-10 w-full max-w-md p-7 sm:p-9"
      onSubmit={handleSignup}
    >
      <h1 className="text-2xl font-bold text-navy-800">Créer un compte</h1>
      <p className="mb-6 mt-1 text-sm text-slate-500">Gratuit, sans carte bancaire.</p>

      <input type="text" name="nom" placeholder="Nom" required value={form.nom}
        onChange={handleChange} className="input mb-3" />
      <input type="text" name="prenom" placeholder="Prénom" required value={form.prenom}
        onChange={handleChange} className="input mb-3" />
      <input type="email" name="email" placeholder="Email" required value={form.email}
        onChange={handleChange} className="input mb-3" />
      <input type="password" name="password" placeholder="Mot de passe" required value={form.password}
        onChange={handleChange} className="input mb-4" />

      <label className="mb-1.5 block text-sm font-semibold text-navy-800">Je suis :</label>
      <select name="role" value={form.role} onChange={handleChange} className="input mb-4">
        <option value="eleve">Élève</option>
        <option value="parent">Parent</option>
        <option value="tuteur">Enseignant / Tuteur</option>
      </select>

      {form.role === "tuteur" && (
        <p className="mb-4 rounded-lg bg-brand-50 px-3 py-2 text-xs text-brand-800">
          Vous créerez vos groupes et y ajouterez vos élèves depuis votre espace enseignant.
        </p>
      )}

      {form.role === "parent" && (
        <div className="mb-4">
          <label className="mb-2 block text-sm font-semibold text-navy-800">Ajouter un enfant (optionnel)</label>
          {childrenEmails.map((email, index) => (
            <div key={index} className="flex items-center mb-2">
              <input type="email" placeholder="Email de l'enfant" value={email}
                onChange={(e) => handleChildEmailChange(index, e.target.value)}
                className="input w-full" />
              <button type="button" onClick={() => {
                const newEmails = [...childrenEmails];
                newEmails.splice(index, 1);
                setChildrenEmails(newEmails);
              }} className="ml-2 text-red-600 font-bold">❌</button>
            </div>
          ))}
          <button type="button" onClick={addChildEmail} className="text-sm font-medium text-brand-700 hover:underline">
            {childrenEmails.length ? "+ Ajouter un autre enfant" : "+ Ajouter l'email de mon enfant"}
          </button>
        </div>
      )}

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          ⚠️ {error}
        </div>
      )}

      <button type="submit"
        className="btn btn-primary w-full">
        S'inscrire
      </button>

      <div className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-600">
        Déjà un compte ?{" "}
        <span className="cursor-pointer font-semibold text-brand-700 hover:underline"
          onClick={() => router.push("/login")}>
          Se connecter
        </span>
      </div>
    </form>
  );
}

// ─── Vérifie si un parent attend cet email et crée un linkRequest ────────────
async function createLinkRequestsIfNeeded(_childId: string, _childEmail: string) {
  try {
    // Le backend retrouve les parents en attente et crée les demandes de liaison.
    await ensureLinkRequests();
  } catch (err) {
    console.error("Erreur createLinkRequestsIfNeeded:", err);
  }
}
