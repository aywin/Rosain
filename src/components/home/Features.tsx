import { Bot, ClipboardCheck, FileText, LineChart, PlayCircle, Users } from "lucide-react";

const FEATURES = [
  { icon: PlayCircle, title: "Cours vidéo", text: "Des leçons claires, organisées par niveau et par matière, avec transcription pour réviser." },
  { icon: ClipboardCheck, title: "Quiz interactifs", text: "Testez-vous pendant la vidéo et voyez tout de suite ce qui est acquis." },
  { icon: FileText, title: "Exercices corrigés", text: "Des exercices classés par difficulté, avec correction détaillée et formules lisibles." },
  { icon: Bot, title: "Assistant IA", text: "Posez vos questions sur un cours ou un exercice et recevez une explication guidée." },
  { icon: LineChart, title: "Progression suivie", text: "Chaque vidéo, quiz et exercice est enregistré pour reprendre là où vous vous êtes arrêté." },
  { icon: Users, title: "Parents et enseignants", text: "Les parents suivent leurs enfants ; les enseignants créent des groupes, des devoirs et corrigent en ligne." },
];

export default function Features() {
  return (
    <section className="section bg-slate-50">
      <div className="container-page">
        <div className="max-w-2xl">
          <span className="eyebrow">Fonctionnalités</span>
          <h2 className="section-title">Tout ce qu&apos;il faut pour apprendre efficacement</h2>
          <p className="section-lead">Une seule plateforme pour suivre les cours, s&apos;entraîner et être accompagné.</p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="card card-hover p-6">
              <span className="mb-4 grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand-700">
                <Icon size={22} />
              </span>
              <h3 className="text-lg font-bold text-navy-800">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
