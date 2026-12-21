import Link from "next/link";
import { ArrowRight, Check, GraduationCap, School, Users } from "lucide-react";

const AUDIENCES = [
  {
    icon: GraduationCap,
    title: "Élèves",
    points: ["Cours vidéo, quiz et exercices corrigés", "Assistant IA pour comprendre et s'entraîner", "Devoirs à rendre en ligne"],
    cta: "Je suis élève",
    href: "/signup",
  },
  {
    icon: Users,
    title: "Parents et tuteurs",
    points: ["Progression de chaque enfant en un coup d'œil", "Temps passé et résultats aux quiz", "Liaison simple par email"],
    cta: "Je suis parent",
    href: "/signup",
  },
  {
    icon: School,
    title: "Enseignants",
    points: ["Groupes d'élèves et devoirs en ligne", "Correction et commentaires par élève", "Bibliothèque de ressources personnelles"],
    cta: "Je suis enseignant",
    href: "/signup",
  },
];

export default function Audiences() {
  return (
    <section className="section bg-slate-50">
      <div className="container-page">
        <div className="max-w-2xl">
          <span className="eyebrow">Pour qui ?</span>
          <h2 className="section-title">Une plateforme pensée pour chaque rôle</h2>
        </div>

        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {AUDIENCES.map(({ icon: Icon, title, points, cta, href }) => (
            <div key={title} className="card flex flex-col p-7">
              <span className="mb-4 grid h-12 w-12 place-items-center rounded-xl bg-navy-800 text-white">
                <Icon size={24} />
              </span>
              <h3 className="text-xl font-bold text-navy-800">{title}</h3>
              <ul className="mt-4 flex-1 space-y-2.5">
                {points.map((p) => (
                  <li key={p} className="flex gap-2.5 text-sm text-slate-600">
                    <Check size={17} className="mt-0.5 shrink-0 text-leaf-600" />
                    {p}
                  </li>
                ))}
              </ul>
              <Link href={href} className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:text-brand-800">
                {cta} <ArrowRight size={16} />
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
