// Affiché pendant le chargement d'une page : évite l'écran blanc entre deux navigations.
export default function Loading() {
  return (
    <div className="grid min-h-[50vh] place-items-center" role="status" aria-live="polite">
      <div className="flex flex-col items-center gap-3 text-slate-500">
        <span className="h-9 w-9 animate-spin rounded-full border-[3px] border-brand-100 border-t-brand-700" />
        <span className="text-sm">Chargement…</span>
      </div>
    </div>
  );
}
