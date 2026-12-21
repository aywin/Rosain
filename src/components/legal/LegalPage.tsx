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
      <h1 className="text-3xl font-bold mb-2" style={{ color: "#25364C" }}>
        {title}
      </h1>
      <p className="text-sm text-gray-500 mb-8">Dernière mise à jour : {updated}</p>
      <div className="space-y-6 text-gray-700 leading-relaxed [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-[#25364C] [&_h2]:mb-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:space-y-1 [&_a]:text-[#1F77B0] [&_a]:underline">
        {children}
      </div>
    </div>
  );
}
