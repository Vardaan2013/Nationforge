import type { ReactNode } from "react";

export const Panel = ({ title, children, className = "" }: { title?: string; children: ReactNode; className?: string }) => (
  <section className={`panel p-4 ${className}`}>
    {title && <h3 className="text-amber-200 text-sm uppercase mb-3 border-b border-amber-200/20 pb-1">{title}</h3>}
    {children}
  </section>
);
export const Stat = ({ label, value, tone }: { label: string; value: ReactNode; tone?: "good"|"bad" }) => (
  <div><div className="text-[10px] uppercase tracking-widest text-slate-400">{label}</div>
    <div className={`text-lg font-semibold tabular-nums ${tone === "good" ? "text-emerald-300" : tone === "bad" ? "text-rose-300" : "text-cyan-100"}`}>{value}</div></div>
);
export const Bar = ({ label, value, invert }: { label: string; value: number; invert?: boolean }) => {
  const good = invert ? 100 - value : value;
  return (<div className="mb-2"><div className="flex justify-between text-xs"><span>{label}</span><span className="tabular-nums">{value.toFixed(0)}</span></div>
    <div className="h-1.5 bg-slate-800 rounded"><div className="h-1.5 rounded transition-all duration-500"
      style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: good > 60 ? "#34d399" : good > 35 ? "#d4af55" : "#fb7185" }} /></div></div>);
};
export const Slider = ({ label, value, min, max, step = 0.5, onChange, unit = "%" }:
  { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void }) => (
  <label className="block mb-2 text-xs"><div className="flex justify-between capitalize"><span>{label}</span><b className="text-cyan-200">{value}{unit}</b></div>
    <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(+e.target.value)} /></label>
);
export const money = (v: number, sym = "¤") => {
  const a = Math.abs(v), s = v < 0 ? "-" : "";
  return s + sym + (a >= 1e6 ? (a / 1e6).toFixed(2) + "T" : a >= 1000 ? (a / 1000).toFixed(1) + "B" : a.toFixed(0) + "M");
};
export const people = (m: number) => (m >= 1 ? m.toFixed(2) + "M" : (m * 1000).toFixed(0) + "k");