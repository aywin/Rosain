"use client";

import { Lightbulb, Users, Target } from "lucide-react";

export default function AboutUsPage() {
  return (
    <div className="bg-white min-h-[calc(100dvh-4rem)] text-slate-800">
      {/* Hero */}
      <section className="bg-gradient-to-br from-navy-900 via-navy-800 to-brand-800 py-16 md:py-20 text-white">
        <div className="max-w-5xl mx-auto px-6 text-center">
          <h1 className="text-4xl md:text-5xl font-extrabold mb-4">À propos de Rosaine Academy</h1>
          <p className="text-lg opacity-90 max-w-3xl mx-auto">
            Transformer l’apprentissage grâce à la pédagogie, la technologie et l’innovation.
          </p>
        </div>
      </section>

      {/* Vision / Mission / Équipe */}
      <section className="container-page section grid md:grid-cols-3 gap-6">
        <div className="card p-7 text-center">
          <Lightbulb className="mx-auto h-12 w-12 text-brand-700 mb-4" />
          <h3 className="text-xl font-semibold mb-2">Notre Vision</h3>
          <p className="text-slate-600">
            Offrir une éducation moderne, motivante et adaptée à chaque étudiant,
            avec des contenus pertinents et interactifs.
          </p>
        </div>

        <div className="card p-7 text-center">
          <Target className="mx-auto h-12 w-12 text-leaf-600 mb-4" />
          <h3 className="text-xl font-semibold mb-2">Notre Mission</h3>
          <p className="text-slate-600">
            Structurer l’apprentissage étape par étape et intégrer des outils
            comme des quiz et un chatbot intelligent pour mieux vous accompagner.
          </p>
        </div>

        <div className="card p-7 text-center">
          <Users className="mx-auto h-12 w-12 text-brand-700 mb-4" />
          <h3 className="text-xl font-semibold mb-2">Notre Équipe</h3>
          <p className="text-slate-600">
            Une startup composée d’ingénieurs passionnés par le développement web
            et l’intelligence artificielle, déterminés à transformer l’éducation.
          </p>
        </div>
      </section>

      {/* Texte final */}
      <section className="max-w-3xl mx-auto px-6 pb-16 text-center">
        <p className="text-lg text-slate-700 leading-relaxed">
          Chez <span className="font-semibold text-brand-700">Rosaine Academy</span>,
          chaque étape franchie vous rapproche de vos objectifs. Nous croyons que
          l’éducation doit être à la fois sérieuse et engageante, pour vous préparer
          à vos examens tout en gardant le plaisir d’apprendre.
        </p>
      </section>
    </div>
  );
}
