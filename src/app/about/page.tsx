import Link from "next/link";
import { ArrowRight, Lightbulb, Target, Users, PlayCircle, ListChecks, Sparkles } from "lucide-react";

const PILLARS = [
  { icon: Lightbulb, title: "Notre vision", text: "Offrir une éducation moderne, motivante et adaptée à chaque élève, avec des contenus pertinents et interactifs.", tone: "bg-brand-50 text-brand-700" },
  { icon: Target, title: "Notre mission", text: "Structurer l'apprentissage étape par étape et intégrer des outils comme des quiz et un assistant intelligent pour mieux accompagner.", tone: "bg-leaf-50 text-leaf-700" },
  { icon: Users, title: "Notre équipe", text: "Une startup d'ingénieurs passionnés par le développement web et l'intelligence artificielle, déterminés à transformer l'éducation.", tone: "bg-navy-50 text-navy-700" },
];

const STEPS = [
  { icon: PlayCircle, title: "Apprendre", text: "Des vidéos de cours structurées, avec des quiz intégrés pour vérifier la compréhension." },
  { icon: ListChecks, title: "S'entraîner", text: "Des exercices corrigés et interactifs pour consolider chaque chapitre." },
  { icon: Sparkles, title: "Être accompagné", text: "Un assistant IA disponible à tout moment, et un suivi pour les parents et les enseignants." },
];

export default function AboutPage() {
  return (
    <div className="bg-white text-slate-800">
      <section className="relative overflow-hidden bg-gradient-to-br from-navy-900 via-navy-800 to-brand-800 py-16 text-white md:py-20">
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/5" />
        <div className="pointer-events-none absolute -bottom-20 left-10 h-48 w-48 rounded-full bg-white/5" />
        <div className="container-page relative max-w-4xl text-center">
          <span className="eyebrow !text-brand-300">À propos</span>
          <h1 className="mt-2 font-display text-4xl font-extrabold md:text-5xl">Rosaine Academy</h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-white/80">
            Transformer l&apos;apprentissage grâce à la pédagogie, la technologie et l&apos;innovation.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container-page grid gap-6 md:grid-cols-3">
          {PILLARS.map(({ icon: Icon, title, text, tone }) => (
            <div key={title} className="card card-hover p-7">
              <span className={`grid h-12 w-12 place-items-center rounded-xl ${tone}`}><Icon size={24} /></span>
              <h2 className="mt-5 text-xl font-bold text-navy-800">{title}</h2>
              <p className="mt-2 text-slate-600">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="section bg-slate-50">
        <div className="container-page">
          <div className="mx-auto max-w-2xl text-center">
            <span className="eyebrow">Notre approche</span>
            <h2 className="section-title">Trois étapes pour progresser</h2>
          </div>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {STEPS.map(({ icon: Icon, title, text }, i) => (
              <div key={title} className="relative rounded-2xl border border-slate-200 bg-white p-7">
                <span className="absolute right-5 top-4 font-display text-5xl font-extrabold text-slate-100">{i + 1}</span>
                <Icon size={26} className="relative text-brand-700" />
                <h3 className="relative mt-4 text-lg font-bold text-navy-800">{title}</h3>
                <p className="relative mt-1.5 text-sm text-slate-600">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container-page max-w-3xl text-center">
          <p className="text-lg leading-relaxed text-slate-700">
            Chez <span className="font-semibold text-brand-700">Rosaine Academy</span>, chaque étape franchie vous rapproche de vos objectifs.
            Nous croyons que l&apos;éducation doit être à la fois sérieuse et engageante, pour vous préparer à vos examens tout en gardant le plaisir d&apos;apprendre.
          </p>
          <Link href="/courses" className="btn btn-primary btn-lg mt-8 inline-flex items-center gap-2">
            Découvrir les cours <ArrowRight size={18} />
          </Link>
        </div>
      </section>
    </div>
  );
}
