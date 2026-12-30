import { useRef, useState } from "react";
import { motion } from "framer-motion";
import { deleteSave, exportSave, importSave, listSaves, loadGame, renameSave } from "../game/saves";
import type { Game } from "../game/types";
import type { Settings } from "../store";
import { dateOf } from "../game/engine";

export function SaveList({ onLoad }: { onLoad: (g: Game) => void }) {
  const [saves, setSaves] = useState(listSaves);
  const [msg, setMsg] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [confirm, setConfirm] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const refresh = () => setSaves(listSaves());
  const open = (id: string, fn: (g: Game) => void) => { const g = loadGame(id); g ? fn(g) : setMsg("This save is damaged and cannot be loaded."); };
  return (<div className="space-y-2">
    {!saves.length && <p className="text-slate-400 text-sm">No saved nations yet.</p>}
    {saves.map(s => <div key={s.id} className="flex flex-wrap items-center gap-2 border-b border-slate-700 pb-2">
      {editing?.id === s.id
        ? <><input value={editing.name} onChange={e => setEditing({ id: s.id, name: e.target.value })} />
            <button className="btn" onClick={() => { if (editing.name.trim()) renameSave(s.id, editing.name.trim()); setEditing(null); refresh(); }}>OK</button></>
        : <div className="flex-1"><b>{s.name}</b><div className="text-xs text-slate-400">{s.month} months played · {new Date(s.updated).toLocaleString()}</div></div>}
      <button className="btn" onClick={() => open(s.id, onLoad)}>Load</button>
      <button className="btn" onClick={() => setEditing({ id: s.id, name: s.name })}>Rename</button>
      <button className="btn" onClick={() => open(s.id, exportSave)}>Export</button>
      <button className="btn" onClick={() => { if (confirm === s.id) { deleteSave(s.id); refresh(); } else setConfirm(s.id); }}>{confirm === s.id ? "Confirm?" : "Delete"}</button>
    </div>)}
    <input ref={file} type="file" accept=".json" hidden onChange={async e => {
      const f = e.target.files?.[0]; if (f) { setMsg(await importSave(f)); refresh(); } e.target.value = "";
    }} />
    <button className="btn" onClick={() => file.current?.click()}>Import JSON save</button>
    <p className="text-xs text-amber-200">{msg}</p>
  </div>);
}

export default function Menu({ onNew, onLoad, settings, onSettings }:
  { onNew: () => void; onLoad: (g: Game) => void; settings: Settings; onSettings: (s: Settings) => void }) {
  const [view, setView] = useState<""|"load"|"help"|"settings">("");
  const latest = listSaves()[0];
  const resume = () => { const g = latest && loadGame(latest.id); g ? onLoad(g) : setView("load"); };
  const items: [string, () => void, boolean][] = [
    ["New Game", onNew, false], ["Continue Game", resume, !latest], ["Load Save", () => setView("load"), false],
    ["How to Play", () => setView("help"), false], ["Settings", () => setView("settings"), false],
  ];
  return (<div className="min-h-screen flex flex-col items-center justify-center p-6 text-center">
    <motion.h1 initial={{ opacity: 0, y: -30 }} animate={{ opacity: 1, y: 0 }} className="text-5xl md:text-7xl text-amber-200">NATIONFORGE</motion.h1>
    <div className="text-cyan-300 tracking-[0.3em] text-xs mt-2">CREATE YOUR NATION. SHAPE YOUR DESTINY.</div>
    <p className="serif italic text-slate-300 mt-4 mb-8">"Every nation has a beginning. Every decision shapes its future."</p>
    {!view && <div className="flex flex-col gap-3 w-64">
      {items.map(([label, fn, off], i) => <motion.button key={label} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }}
        transition={{ delay: i * 0.08 }} className="btn !py-3 !text-base serif" disabled={off} onClick={fn}>{label}</motion.button>)}
    </div>}
    {view && <div className="panel p-6 w-full max-w-2xl text-left">
      {view === "load" && <SaveList onLoad={onLoad} />}
      {view === "help" && <div className="text-sm space-y-2">
        <p><b>Goal:</b> govern for decades. Keep stability and approval up, and win elections if your government holds them.</p>
        <p><b>Time:</b> each turn is one month. Advancing stops when an event needs a decision. Play runs continuously until paused.</p>
        <p><b>Economy:</b> output depends on workforce, education, connectivity, energy, institutions, taxes and interest rates. Deficits add demand and debt; high debt and weak currency raise inflation.</p>
        <p><b>Building:</b> open Map, pick a project, click a site. 25% is paid up front, the rest monthly. Missing iron or timber is imported at a premium.</p>
        <p><b>Politics:</b> policies, laws, ministers and treaties cost political capital, which regrows faster when you are popular.</p>
        <p><b>Watch out:</b> energy and housing shortages, resource dependence, environmental damage and prolonged unrest.</p>
        <p className="text-slate-400">The demographic and economic models are simplified teaching models, not predictions.</p>
      </div>}
      {view === "settings" && <div className="space-y-3 text-sm">
        <label className="flex gap-2"><input type="checkbox" checked={settings.autosave} onChange={e => onSettings({ ...settings, autosave: e.target.checked })} />Autosave</label>
        <label className="flex gap-2"><input type="checkbox" checked={settings.animations} onChange={e => onSettings({ ...settings, animations: e.target.checked })} />Animations</label>
        <label className="block">Play speed <select value={settings.speed} onChange={e => onSettings({ ...settings, speed: +e.target.value })}>
          <option value={1600}>Slow</option><option value={900}>Normal</option><option value={350}>Fast</option></select></label>
      </div>}
      <button className="btn mt-4" onClick={() => setView("")}>Back</button>
    </div>}
  </div>);
}
export { dateOf };