"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import { NOTIFY_EVENT, type NotifyDetail } from "@/lib/notify";

const STYLES = {
  success: { box: "border-leaf-200 bg-leaf-50 text-leaf-900", Icon: CheckCircle2, color: "text-leaf-700" },
  error: { box: "border-red-200 bg-red-50 text-red-900", Icon: AlertCircle, color: "text-red-600" },
  info: { box: "border-brand-200 bg-brand-50 text-brand-900", Icon: Info, color: "text-brand-600" },
} as const;

export default function Toaster() {
  const [items, setItems] = useState<NotifyDetail[]>([]);

  useEffect(() => {
    const onNotify = (e: Event) => {
      const detail = (e as CustomEvent<NotifyDetail>).detail;
      setItems((prev) => [...prev, detail]);
      setTimeout(() => setItems((prev) => prev.filter((i) => i.id !== detail.id)), 5000);
    };
    window.addEventListener(NOTIFY_EVENT, onNotify);
    return () => window.removeEventListener(NOTIFY_EVENT, onNotify);
  }, []);

  return (
    <div className="fixed top-4 right-4 z-[100] flex flex-col gap-2 w-[min(92vw,380px)]" role="status" aria-live="polite">
      {items.map(({ id, message, type }) => {
        const { box, Icon, color } = STYLES[type];
        return (
          <div key={id} className={`flex items-start gap-3 rounded-xl border px-4 py-3 shadow-lg ${box}`}>
            <Icon size={20} className={`${color} shrink-0 mt-0.5`} />
            <p className="text-sm flex-1 whitespace-pre-line">{message}</p>
            <button
              onClick={() => setItems((prev) => prev.filter((i) => i.id !== id))}
              className="opacity-60 hover:opacity-100"
              aria-label="Fermer"
            >
              <X size={16} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
