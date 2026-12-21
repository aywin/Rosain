"use client";

import { MathJax, MathJaxContext } from "better-react-mathjax";
import React, { useRef, useEffect } from "react";
import { mathJaxConfig } from "@/components/admin/utils/mathjaxConfig";

type Props = {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
};

// Ajoute automatiquement $...$ si aucun délimiteur détecté
function ensureMathDelimiters(v: string): string {
  const hasInlineMath =
    /\$.*\$/.test(v) ||
    v.includes("\\(") ||
    v.includes("\\[") ||
    v.startsWith("$$");

  return hasInlineMath ? v : `$${v}$`;
}

export default function LatexInput({ value, onChange, placeholder }: Props) {
  const previewRef = useRef<HTMLDivElement>(null);

  // Rendre le contenu sélectionnable
  useEffect(() => {
    if (previewRef.current) {
      previewRef.current.style.userSelect = "text";
      previewRef.current.style.webkitUserSelect = "text";
    }
  }, [value]);

  return (
    <MathJaxContext config={mathJaxConfig}>
      <div className="flex flex-col gap-1">
        {/* Champ de saisie */}
        <input
          type="text"
          className="border border-slate-300 rounded px-2 py-1 text-sm w-full font-mono focus:outline-none focus:ring-2 focus:ring-brand-500"
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />

        {/* Aperçu rendu */}
        {value && value.trim() && (
          <div
            ref={previewRef}
            className="bg-slate-50 border border-slate-200 rounded px-2 py-1 text-sm text-brand-700 select-text"
          >
            <MathJax dynamic>{ensureMathDelimiters(value)}</MathJax>
          </div>
        )}
      </div>
    </MathJaxContext>
  );
}
