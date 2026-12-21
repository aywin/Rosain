import type { Metadata } from "next";
import LegalPage, { CONTACT_EMAIL } from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Conditions d'utilisation – Rosaine Academy",
  description: "Les règles d'utilisation de la plateforme Rosaine Academy.",
};

export default function TermsPage() {
  return (
    <LegalPage title="Conditions d'utilisation" updated="21 décembre 2026">
      <section>
        <h2>1. Objet</h2>
        <p>
          Rosaine Academy propose des contenus pédagogiques (cours vidéo, quiz, exercices) et un
          assistant IA d&apos;aide aux révisions. En créant un compte, vous acceptez ces conditions.
        </p>
      </section>
      <section>
        <h2>2. Compte</h2>
        <ul>
          <li>Les informations fournies doivent être exactes.</li>
          <li>Vous êtes responsable de la confidentialité de votre mot de passe.</li>
          <li>Les mineurs doivent s&apos;inscrire avec l&apos;accord d&apos;un parent ou tuteur.</li>
        </ul>
      </section>
      <section>
        <h2>3. Assistant IA</h2>
        <p>
          L&apos;assistant est une aide à l&apos;apprentissage. Ses réponses peuvent contenir des
          erreurs : vérifiez-les avec votre cours ou votre professeur. Des limites quotidiennes
          d&apos;utilisation s&apos;appliquent selon votre formule.
        </p>
      </section>
      <section>
        <h2>4. Utilisation acceptable</h2>
        <ul>
          <li>Ne pas partager vos identifiants ni usurper une identité.</li>
          <li>Ne pas copier, revendre ou redistribuer les contenus sans autorisation.</li>
          <li>Ne pas tenter de contourner les limites ou la sécurité de la plateforme.</li>
        </ul>
      </section>
      <section>
        <h2>5. Propriété intellectuelle</h2>
        <p>
          Les cours, vidéos, exercices et la marque Rosaine Academy sont protégés. Leur usage est
          limité à un cadre personnel et pédagogique.
        </p>
      </section>
      <section>
        <h2>6. Responsabilité</h2>
        <p>
          Nous mettons tout en œuvre pour assurer la disponibilité du service, sans garantie
          d&apos;absence d&apos;interruption. Nous ne garantissons pas de résultats scolaires.
        </p>
      </section>
      <section>
        <h2>7. Suspension et contact</h2>
        <p>
          Un compte peut être suspendu en cas de non-respect de ces conditions. Questions :{" "}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>
      </section>
    </LegalPage>
  );
}
