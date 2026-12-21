import type { LucideIcon } from "lucide-react";

export default function Stat({ icon: Icon, value, label, tone }: { icon: LucideIcon; value: number | string; label: string; tone: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <span className={`grid h-9 w-9 place-items-center rounded-xl ${tone}`}><Icon className="h-5 w-5" /></span>
      <p className="mt-3 text-3xl font-extrabold text-slate-800">{value}</p>
      <p className="text-xs text-slate-500">{label}</p>
    </div>
  );
}
