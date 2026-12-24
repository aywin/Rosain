import Image from "next/image";
import Link from "next/link";

const CONTACT_EMAIL = "contact@rosaineacademy.com";

const COLUMNS = [
  {
    title: "Apprendre",
    links: [
      { label: "Catalogue de cours", href: "/courses" },
      { label: "Exercices", href: "/exercices" },
      { label: "Formules", href: "/pricing" },
    ],
  },
  {
    title: "Rosaine Academy",
    links: [
      { label: "À propos", href: "/about" },
      { label: "Créer un compte", href: "/signup" },
      { label: "Se connecter", href: "/login" },
    ],
  },
  {
    title: "Informations",
    links: [
      { label: "Politique de confidentialité", href: "/privacy" },
      { label: "Conditions d'utilisation", href: "/terms" },
    ],
  },
];

export default function Footer() {
  return (
    <footer className="mt-auto bg-navy-900 text-navy-200">
      <div className="container-page grid gap-10 py-12 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <Link href="/" className="inline-flex items-center gap-3">
            <Image src="/logo-mark.png" alt="Rosaine Academy" width={40} height={40} className="rounded-full" />
            <span className="font-display text-lg font-bold text-white">Rosaine Academy</span>
          </Link>
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-navy-300">
            Cours vidéo, quiz, exercices et assistant IA pour apprendre à votre rythme.
          </p>
          <a href={`mailto:${CONTACT_EMAIL}`} className="mt-4 inline-block text-sm font-medium text-brand-300 hover:text-brand-200">
            {CONTACT_EMAIL}
          </a>
        </div>

        {COLUMNS.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <h3 className="mb-4 text-sm font-semibold text-white">{col.title}</h3>
            <ul className="space-y-2.5 text-sm">
              {col.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="text-navy-300 transition hover:text-white">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      <div className="border-t border-white/10">
        <div className="container-page py-5 text-center text-xs text-navy-400 md:text-left">
          &copy; {new Date().getFullYear()} Rosaine Academy. Tous droits réservés.
        </div>
      </div>
    </footer>
  );
}
