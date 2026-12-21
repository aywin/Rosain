// app/layout.tsx
import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import FooterGate from "@/components/FooterGate";
import Toaster from "@/components/ui/Toaster";
import { MathJaxContext } from "better-react-mathjax";
import { mathJaxConfig } from "@/components/admin/utils/mathjaxConfig";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://rosaine.vercel.app"),
  title: {
    default: "Rosaine Academy – Apprenez à votre rythme",
    template: "%s | Rosaine Academy",
  },
  description:
    "Cours vidéo, quiz interactifs, exercices corrigés et assistant IA pour réussir à l'école. Suivi personnalisé pour élèves, parents et professeurs.",
  applicationName: "Rosaine Academy",
  icons: { icon: "/logo.jpg", shortcut: "/logo.jpg", apple: "/logo.jpg" },
  openGraph: {
    type: "website",
    locale: "fr_FR",
    siteName: "Rosaine Academy",
    title: "Rosaine Academy – Apprenez à votre rythme",
    description: "Cours vidéo, quiz, exercices et assistant IA avec un suivi personnalisé.",
    images: ["/logo.jpg"],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr" className={`${inter.variable} ${jakarta.variable}`}>
      <body className="flex min-h-screen flex-col font-sans">
        <Header />
        <main className="flex-grow">
          <MathJaxContext version={3} config={mathJaxConfig}>
            {children}
          </MathJaxContext>
        </main>
        <FooterGate>
          <Footer />
        </FooterGate>
        <Toaster />
      </body>
    </html>
  );
}