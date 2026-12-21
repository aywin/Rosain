import Link from "next/link";
import { ArrowRight, Check, GraduationCap, School, Users } from "lucide-react";

const AUDIENCES = [
  {
    icon: GraduationCap,
    label: "Élève",
    title: "Je veux progresser",
    points: ["Cours vidéo, quiz et exercices corrigés", "Assistant IA pour comprendre et s'entraîner", "Devoirs à rendre en ligne"],
    cta: "Commencer en tant qu'élève",
    href: "/signup",
    tone: "from-brand-700 to-brand-900",
    chip: "bg-brand-50 text-brand-800",
  },
  {
    icon: Users,
    label: "Parent",
    title: "Je veux suivre mon enfant",
    points: ["Progression de chaque enfant en un coup d'œil", "Temps passé et résultats aux quiz", "Liaison simple par email"],
    cta: "Commencer en tant que parent",
    href: "/signup",
    tone: "from-navy-700 to-navy-900",
    chip: "bg-navy-50 text-navy-800",
  },
  {
    icon: School,
    label: "Enseignant",
    title: "Je veux animer ma classe",
    points: ["Groupes d'élèves et devoirs en ligne", "Correction et commentaires par élève", "Bibliothèque de ressources personnelles"],
    cta: "Commencer en tant qu'enseignant",
    href: "/signup",
    tone: "from-leaf-600 to-leaf-800",
    chip: "bg-leaf-50 text-leaf-800",
  },
];

export default function Audiences() {
  return (
    <section className="section bg-slate-50">
      <div className="container-page">
        <div className="mx-auto max-w-2xl text-center">
          <span className="eyebrow">Commencer</span>
          <h2 className="section-title">Quel est votre profil ?</h2>
          <p className="section-lead mx-auto">Un espace adapté à chacun, avec les mêmes cours en commun.</p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {AUDIENCES.map(({ icon: Icon, label, title, points, cta, href, tone, chip }) => (
            <div key={label} className="card card-hover flex flex-col overflow-hidden">
              <div className={`relative bg-gradient-to-br ${tone} px-7 py-7 text-white`}>
                <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/10" />
                <div className="pointer-events-none absolute -bottom-10 right-10 h-24 w-24 rounded-full bg-white/10" />
                <span className="relative grid h-12 w-12 place-items-center rounded-xl bg-white/15 ring-1 ring-white/25">
                  <Icon size={24} />
                </span>
                <p className="relative mt-5 text-xs font-bold uppercase tracking-widest text-white/70">{label}</p>
                <h3 className="relative mt-1 text-xl font-bold">{title}</h3>
              </div>
              <div className="flex flex-1 flex-col p-7">
                <ul className="flex-1 space-y-3">
                  {points.map((p) => (
                    <li key={p} className="flex gap-2.5 text-sm text-slate-600">
                      <Check size={17} className="mt-0.5 shrink-0 text-leaf-600" />
                      {p}
                    </li>
                  ))}
                </ul>
                <Link href={href} className={`mt-7 inline-flex items-center justify-between rounded-xl px-4 py-3 text-sm font-semibold transition hover:brightness-95 ${chip}`}>
                  {cta} <ArrowRight size={16} />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
