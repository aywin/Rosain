import type { Metadata } from "next";
import LegalPage, { CONTACT_EMAIL } from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Politique de confidentialité – Rosaine Academy",
  description: "Comment Rosaine Academy collecte, utilise et protège vos données personnelles.",
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Politique de confidentialité" updated="21 décembre 2026">
      <section>
        <h2>1. Qui sommes-nous ?</h2>
        <p>
          Rosaine Academy est une plateforme d&apos;apprentissage en ligne (cours vidéo, quiz,
          exercices et assistant pédagogique). Pour toute question sur vos données :{" "}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>
      </section>
      <section>
        <h2>2. Données collectées</h2>
        <ul>
          <li>Compte : nom, adresse email, rôle (élève, parent, tuteur, professeur), niveau scolaire.</li>
          <li>Apprentissage : progression dans les cours, résultats de quiz, devoirs rendus.</li>
          <li>Assistant IA : vos questions, les images d&apos;exercices envoyées et le nombre de requêtes utilisées (quotas).</li>
          <li>Liens familiaux : association entre un parent ou tuteur et ses enfants.</li>
        </ul>
      </section>
      <section>
        <h2>3. Finalités</h2>
        <ul>
          <li>Fournir le service et suivre votre progression.</li>
          <li>Permettre aux parents et professeurs de suivre les élèves rattachés.</li>
          <li>Répondre à vos questions via l&apos;assistant IA et appliquer les limites d&apos;usage.</li>
          <li>Assurer la sécurité et améliorer la plateforme.</li>
        </ul>
      </section>
      <section>
        <h2>4. Prestataires</h2>
        <p>
          Vos données sont traitées par Google Firebase (authentification et base de données),
          Firebase Storage (fichiers), Google Gemini (génération des réponses de l&apos;assistant) et notre
          hébergeur. Les questions et images envoyées à l&apos;assistant sont transmises à Google
          pour produire la réponse. Ne partagez pas d&apos;informations sensibles dans l&apos;assistant.
        </p>
      </section>
      <section>
        <h2>5. Mineurs</h2>
        <p>
          Les élèves mineurs doivent utiliser Rosaine Academy avec l&apos;accord de leur parent ou
          tuteur légal. Un parent peut demander l&apos;accès, la correction ou la suppression des
          données de son enfant en nous écrivant.
        </p>
      </section>
      <section>
        <h2>6. Conservation et vos droits</h2>
        <p>
          Vos données sont conservées tant que votre compte est actif. Vous pouvez demander
          l&apos;accès, la rectification, l&apos;export ou la suppression de vos données à tout moment à{" "}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>
      </section>
      <section>
        <h2>7. Cookies</h2>
        <p>
          Nous utilisons uniquement le stockage nécessaire au fonctionnement du service
          (session de connexion, préférences). Aucun cookie publicitaire n&apos;est utilisé.
        </p>
      </section>
    </LegalPage>
  );
}
