import Link from "next/link";

export default function FinalCta({ loggedIn, dashHref }: { loggedIn: boolean; dashHref: string }) {
  return (
    <section className="bg-white pb-14 pt-4 md:pb-20">
      <div className="container-page">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-navy-900 via-navy-800 to-brand-800 px-6 py-12 text-center text-white md:px-12 md:py-16">
          <div aria-hidden className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-brand-500/20 blur-3xl" />
          <h2 className="relative text-3xl font-bold md:text-4xl">
            {loggedIn ? "Reprenez là où vous vous êtes arrêté" : "Commencez à apprendre dès aujourd'hui"}
          </h2>
          <p className="relative mx-auto mt-3 max-w-xl text-navy-100">
            {loggedIn
              ? "Votre progression est enregistrée : retrouvez vos cours, vos quiz et vos devoirs."
              : "Créez un compte gratuit et accédez aux cours gratuits, aux quiz et à l'assistant IA."}
          </p>
          <div className="relative mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            {loggedIn ? (
              <Link href={dashHref} className="btn btn-light btn-lg">Accéder à mon espace</Link>
            ) : (
              <>
                <Link href="/signup" className="btn btn-light btn-lg">Créer un compte gratuit</Link>
                <Link href="/login" className="btn btn-outline-light btn-lg">Se connecter</Link>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
