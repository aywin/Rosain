import type { ReactNode } from "react";

export const CONTACT_EMAIL = "contact@rosaineacademy.com";

export default function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <div className="max-w-3xl mx-auto px-5 py-12">
      <h1 className="section-title mb-2">
        {title}
      </h1>
      <p className="text-sm text-slate-500 mb-8">Dernière mise à jour : {updated}</p>
      <div className="space-y-6 text-slate-700 leading-relaxed [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-navy-800 [&_h2]:mb-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:space-y-1 [&_a]:text-brand-700 [&_a]:underline">
        {children}
      </div>
    </div>
  );
}
