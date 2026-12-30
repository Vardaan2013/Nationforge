import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BarChart3, Coins, FlaskConical, Handshake, Landmark, Map as MapIcon, Pause, Pickaxe, Play, Shield, Trophy, Users, Flag as FlagIcon, Save, Home, LayoutDashboard } from "lucide-react";
import { Ctx, type Settings } from "../store";
import type { Game } from "../game/types";
import { advance, dateOf } from "../game/engine";
import { describe, resolve } from "../game/events";
import { exportSave, saveGame } from "../game/saves";
import { gdpOf, popOf } from "../game/data";
import { Flag } from "../ui/Flag";
import { money, people, Stat } from "../ui/kit";
import { Overview, MapPanel, Government, Identity } from "../panels/nation";
import { Economy, Population, Resources, Statistics } from "../panels/economy";
import { Research, Diplomacy, Defence, Achievements } from "../panels/world";

const TABS = [
  ["Command", LayoutDashboard, Overview], ["Map", MapIcon, MapPanel], ["Government", Landmark, Government], ["Economy", Coins, Economy],
  ["Population", Users, Population], ["Resources", Pickaxe, Resources], ["Research", FlaskConical, Research], ["Diplomacy", Handshake, Diplomacy],
  ["Defence", Shield, Defence], ["Statistics", BarChart3, Statistics], ["Identity", FlagIcon, Identity], ["Honours", Trophy, Achievements],
] as const;

export default function GameScreen({ initial, settings, onExit }: { initial: Game; settings: Settings; onExit: () => void }) {
  const [game, setGame] = useState(initial);
  const latest = useRef(initial);
  const [tab, setTab] = useState(0);
  const [toast, setToast] = useState("");
  const [playing, setPlaying] = useState(false);

  const act = useCallback((fn: (g: Game) => string | void) => {
    try {
      const draft = structuredClone(latest.current);
      const msg = fn(draft);
      latest.current = draft; setGame(draft);
      if (msg) setToast(msg);
    } catch (e) { console.error(e); setToast("That action failed; your nation is unchanged."); setPlaying(false); }
  }, []);

  useEffect(() => {
    if (!settings.autosave) return;
    const id = setTimeout(() => { const err = saveGame(game); if (err) setToast(err); }, 300);
    return () => clearTimeout(id);
  }, [game, settings.autosave]);
  // Save on tab close so the debounce cannot lose progress.
  useEffect(() => {
    const flush = () => { if (settings.autosave) saveGame(latest.current); };
    window.addEventListener("beforeunload", flush);
    return () => window.removeEventListener("beforeunload", flush);
  }, [settings.autosave]);
  useEffect(() => { if (!toast) return; const id = setTimeout(() => setToast(""), 3500); return () => clearTimeout(id); }, [toast]);
  const blocked = game.pending.length > 0 || !!game.gameOver;
  useEffect(() => {
    if (blocked) setPlaying(false);
    if (!playing || blocked) return;
    const id = setInterval(() => act(g => advance(g, 1)), settings.speed);
    return () => clearInterval(id);
  }, [playing, blocked, settings.speed, act]);

  const Current = TABS[tab][2];
  const sym = game.identity.symbol;
  const event = game.pending[0] && !game.gameOver ? describe(game, game.pending[0].id, game.pending[0].target) : null;

  return (<Ctx.Provider value={{ game, act }}>
    <header className="panel !rounded-none sticky top-0 z-20 px-3 py-2 flex flex-wrap items-center gap-4">
      <Flag flag={game.identity.flag} width={48} />
      <div><h2 className="text-amber-200 leading-none">{game.identity.name}</h2><span className="text-xs text-slate-400">{game.identity.leader}</span></div>
      <Stat label="Date" value={dateOf(game)} />
      <Stat label="GDP" value={money(gdpOf(game), sym)} />
      <Stat label="Treasury" value={money(game.econ.treasury, sym)} />
      <Stat label="Population" value={people(popOf(game))} />
      <Stat label="Approval" value={game.politics.approval.toFixed(0) + "%"} tone={game.politics.approval > 45 ? "good" : "bad"} />
      <Stat label="Stability" value={game.politics.stability.toFixed(0)} tone={game.politics.stability > 45 ? "good" : "bad"} />
      <Stat label="Pol. capital" value={game.politics.capital.toFixed(0)} />
      <div className="ml-auto flex flex-wrap gap-1 items-center">
        {[1, 3, 6, 12].map(n => <button key={n} className="btn" disabled={blocked} onClick={() => act(g => {
          const start = g.month; advance(g, n); return `Advanced ${g.month - start} month(s)${g.pending.length ? ": decision required" : ""}.`; })}>+{n}m</button>)}
        <button className={`btn ${playing ? "btn-on" : ""}`} disabled={blocked} onClick={() => setPlaying(!playing)} title={playing ? "Pause" : "Play"}>{playing ? <Pause size={14} /> : <Play size={14} />}</button>
        <button className="btn" title="Save" onClick={() => setToast(saveGame(latest.current) ?? "Game saved.")}><Save size={14} /></button>
        <button className="btn" onClick={() => exportSave(latest.current)}>Export</button>
        <button className="btn" title="Main menu" onClick={() => { if (settings.autosave) saveGame(latest.current); onExit(); }}><Home size={14} /></button>
      </div>
    </header>
    <div className="flex flex-col md:flex-row">
      <nav className="flex md:flex-col overflow-x-auto md:w-40 p-2 gap-1 shrink-0">
        {TABS.map(([name, Icon], i) => <button key={name} className={`btn flex items-center gap-2 whitespace-nowrap ${tab === i ? "btn-on" : ""}`} onClick={() => setTab(i)}><Icon size={14} />{name}</button>)}
      </nav>
      <motion.main key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex-1 p-2 min-w-0"><Current /></motion.main>
    </div>
    <AnimatePresence>{toast && <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
      className="fixed bottom-4 right-4 panel px-4 py-2 text-sm z-50">{toast}</motion.div>}</AnimatePresence>
    {event && <div className="fixed inset-0 bg-black/70 z-40 flex items-center justify-center p-4">
      <motion.div key={game.month + event.title} initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="panel max-w-lg p-6">
        <div className="text-xs text-cyan-300">DECISION REQUIRED · {dateOf(game)}</div>
        <h2 className="text-2xl text-amber-200 mb-2">{event.title}</h2><p className="mb-4">{event.text}</p>
        {event.choices.map((c, i) => <button key={c.label} className="btn w-full text-left mb-2" onClick={() => act(g => resolve(g, i))}>
          <b>{c.label}</b><div className="text-xs text-slate-300">{c.hint}</div></button>)}
      </motion.div></div>}
    {game.gameOver && <div className="fixed inset-0 bg-black/80 z-40 flex items-center justify-center p-4"><div className="panel p-8 text-center max-w-md">
      <h2 className="text-3xl text-rose-300">Your government has fallen</h2><p className="my-3">{game.gameOver}</p>
      <p className="text-sm mb-4">You governed for {Math.floor(game.month / 12)} years.</p>
      <button className="btn mr-2" onClick={() => act(g => {
        g.gameOver = null; g.identity.leader = g.politics.candidates[0]?.name ?? "A successor"; g.politics.approval = 52; g.politics.stability = 50;
        g.politics.badMonths = 0; g.politics.capital = 40; g.pending = [];
        g.politics.parties = [...g.politics.parties.slice(1), g.politics.parties[0]];
        return "A new government takes office. The nation's history continues.";
      })}>Continue as successor</button>
      <button className="btn" onClick={onExit}>Main menu</button>
    </div></div>}
  </Ctx.Provider>);
}