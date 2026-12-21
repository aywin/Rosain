"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { auth, db } from "@/firebase";
import { signInWithEmailAndPassword, sendPasswordResetEmail } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { resolvePendingChildren } from "@/helpers/parentFetchers";

export default function LoginForm() {
  const router = useRouter();
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [resetMode, setResetMode] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm(f => ({ ...f, [e.target.name]: e.target.value }));
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");

    try {
      const userCred = await signInWithEmailAndPassword(auth, form.email, form.password);
      const userId = userCred.user.uid;

      // Résoudre les pendingChildrenEmails si parent/tuteur
      const userSnap = await getDoc(doc(db, "users", userId));
      if (userSnap.exists()) {
        const role = userSnap.data().role;
        if (role === "parent" || role === "tuteur") {
          // Fire-and-forget — ne bloque pas la navigation
          resolvePendingChildren(userId).catch(console.error);
          router.push("/parent");
          return;
        }
      }

      // Retour à la page demandée avant la connexion (chemin interne uniquement)
      const next = new URLSearchParams(window.location.search).get("next");
      router.push(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
    } catch (err: any) {
      const errorMessages: Record<string, string> = {
        "auth/invalid-email": "Adresse email invalide.",
        "auth/user-disabled": "Ce compte a été désactivé.",
        "auth/user-not-found": "Aucun compte associé à cet email.",
        "auth/wrong-password": "Mot de passe incorrect.",
        "auth/invalid-credential": "Email ou mot de passe incorrect.",
      };
      setError(errorMessages[err.code] || "Une erreur est survenue. Réessayez plus tard.");
    }
  };

  const handleForgotPassword = async () => {
    setError("");
    setMessage("");
    if (!form.email) {
      setResetMode(true);
      setError("⚠️ Veuillez entrer votre email pour réinitialiser le mot de passe.");
      return;
    }
    try {
      await sendPasswordResetEmail(auth, form.email);
      setMessage("📧 Un email de réinitialisation a été envoyé à " + form.email);
      setResetMode(true);
    } catch {
      setError("Impossible d'envoyer l'email de réinitialisation.");
    }
  };

  return (
    <form
      className="card mx-auto my-10 w-full max-w-md p-7 sm:p-9"
      onSubmit={handleLogin}
    >
      <h1 className="text-2xl font-bold text-navy-800">Connexion</h1>
      <p className="mb-6 mt-1 text-sm text-slate-500">Heureux de vous revoir. Connectez-vous pour reprendre vos cours.</p>

      <input
        type="email"
        name="email"
        placeholder="Email"
        required
        value={form.email}
        onChange={handleChange}
        className="input mb-3"
      />

      {!resetMode && (
        <input
          type="password"
          name="password"
          placeholder="Mot de passe"
          required
          value={form.password}
          onChange={handleChange}
          className="input mb-3"
        />
      )}

      {error && <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {message && <div className="mb-3 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">{message}</div>}

      {!resetMode ? (
        <button type="submit" className="btn btn-primary w-full">
          Se connecter
        </button>
      ) : (
        <button type="button" className="btn btn-primary w-full" onClick={handleForgotPassword}>
          Envoyer le lien de réinitialisation
        </button>
      )}

      <div className="mt-3 text-right">
        <span className="cursor-pointer text-sm font-medium text-brand-700 hover:underline" onClick={handleForgotPassword}>
          Mot de passe oublié ?
        </span>
      </div>

      <div className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-600">
        Pas encore de compte ?{" "}
        <span className="cursor-pointer font-semibold text-brand-700 hover:underline" onClick={() => router.push("/signup")}>
          S'inscrire
        </span>
      </div>
    </form>
  );
}