const STEPS = [
  { n: "1", title: "Créez votre compte", text: "Inscription gratuite en une minute, en tant qu'élève, parent ou tuteur." },
  { n: "2", title: "Choisissez vos cours", text: "Parcourez le catalogue par niveau et par matière, et commencez par les cours gratuits." },
  { n: "3", title: "Progressez et soyez suivi", text: "Vidéos, quiz et exercices : votre progression est enregistrée et visible des parents." },
];

export default function HowItWorks() {
  return (
    <section className="section bg-white">
      <div className="container-page">
        <div className="mx-auto max-w-2xl text-center">
          <span className="eyebrow">Comment ça marche</span>
          <h2 className="section-title">Prêt en trois étapes</h2>
        </div>

        <ol className="relative mt-12 grid gap-8 md:grid-cols-3">
          <div aria-hidden className="absolute left-[16%] right-[16%] top-6 hidden h-px bg-gradient-to-r from-transparent via-brand-200 to-transparent md:block" />
          {STEPS.map((s) => (
            <li key={s.n} className="relative text-center">
              <span className="relative z-10 mx-auto mb-5 grid h-12 w-12 place-items-center rounded-full bg-brand-700 font-display text-lg font-bold text-white shadow-md ring-8 ring-white">
                {s.n}
              </span>
              <h3 className="text-lg font-bold text-navy-800">{s.title}</h3>
              <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-slate-600">{s.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
