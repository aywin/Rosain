import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Tarifs",
  description: "Formules gratuite et premium pour les élèves, les familles et les établissements.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
