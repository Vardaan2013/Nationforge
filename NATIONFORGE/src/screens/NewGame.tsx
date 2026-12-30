import { useState } from "react";
import { createGame, defaultParams, randomSeed } from "../game/world";
import { GOVS, gdpOf, popOf } from "../game/data";
import type { Game, GenParams } from "../game/types";
import { MapView, LAYERS, type Layer } from "../ui/MapView";
import { CoatOfArms, Flag } from "../ui/Flag";
import { Panel, Stat, money, people } from "../ui/kit";

export default function NewGame({ onStart, onBack }: { onStart: (g: Game) => void; onBack: () => void }) {
  const [mode, setMode] = useState<"random"|"custom"|"advanced">("random");
  const [p, setP] = useState<GenParams>(() => defaultParams(randomSeed()));
  const [preview, setPreview] = useState<Game | null>(null);
  const [layer, setLayer] = useState<Layer>("political");
  const [error, setError] = useState("");

  const generate = () => {
    try {
      let params = p;
      if (mode === "random") {
        const seed = randomSeed();
        const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
        params = { ...defaultParams(seed), size: pick(["small","medium","large","huge"]), population: pick(["tiny","modest","large","vast"]),
          terrain: pick(["balanced","mountainous","flat","forested"]), development: pick(["developing","emerging","developed"]) };
        setP(params);
      }
      setPreview(createGame(params)); setError("");
    } catch (e) { setError("Generation failed, try another seed. " + String(e)); }
  };
  const sel = (key: keyof GenParams, label: string, opts: string[]) => (
    <label className="block text-xs">{label}<select className="block w-full capitalize" value={String(p[key])}
      onChange={e => setP({ ...p, [key]: e.target.value })}>{opts.map(o => <option key={o} value={o}>{o in GOVS ? GOVS[o as keyof typeof GOVS].label : o}</option>)}</select></label>);
  const num = (key: keyof GenParams, label: string, min: number, max: number, step: number) => (
    <label className="block text-xs">{label}: {String(p[key])}<input type="range" min={min} max={max} step={step} value={Number(p[key])}
      onChange={e => setP({ ...p, [key]: +e.target.value })} /></label>);

  return (<div className="max-w-6xl mx-auto p-4 grid lg:grid-cols-[300px_1fr] gap-4">
    <Panel title="Found a nation" className="space-y-3 self-start">
      <div className="flex gap-1">{(["random","custom","advanced"] as const).map(m =>
        <button key={m} className={`btn capitalize ${mode === m ? "btn-on" : ""}`} onClick={() => setMode(m)}>{m}</button>)}</div>
      {mode !== "random" && <>
        <label className="block text-xs">Country name<input className="block w-full" value={p.name} placeholder="Generated if empty" maxLength={30} onChange={e => setP({ ...p, name: e.target.value })} /></label>
        {sel("size", "Country size", ["small","medium","large","huge"])}
        {sel("population", "Population range", ["tiny","modest","large","vast"])}
        {sel("climate", "Climate", ["random","tropical","arid","temperate","cold"])}
        {sel("terrain", "Terrain", ["balanced","mountainous","flat","forested"])}
        {sel("location", "Geography", ["random","coastal","island","archipelago","landlocked"])}
        {sel("development", "Starting development", ["developing","emerging","developed"])}
        {sel("government", "Government", ["random", ...Object.keys(GOVS)])}
        {num("abundance", "Resource abundance", 0.3, 2, 0.1)}
      </>}
      {mode === "advanced" && <>
        <label className="block text-xs">Seed<input className="block w-full" value={p.seed} onChange={e => setP({ ...p, seed: e.target.value })} /></label>
        {num("mountains", "Mountain intensity", 0, 2, 0.1)}
        {num("seaLevel", "Sea level", 0.35, 0.6, 0.01)}
        {num("rivers", "Rivers", 0, 20, 1)}
        {num("neighbours", "Neighbours", 1, 6, 1)}
        {num("regions", "Regions", 3, 12, 1)}
        <label className="block text-xs">Start year (0 = random)<input type="number" min={0} max={2025} className="block w-full" value={p.startYear}
          onChange={e => setP({ ...p, startYear: +e.target.value })}
          onBlur={() => { if (p.startYear && (p.startYear < 1950 || p.startYear > 2025)) setP({ ...p, startYear: Math.min(2025, Math.max(1950, p.startYear)) }); }} /></label>
      </>}
      <div className="flex gap-2"><button className="btn btn-on" onClick={generate}>Generate</button><button className="btn" onClick={onBack}>Back</button></div>
      <p className="text-rose-300 text-xs">{error}</p>
    </Panel>
    {!preview ? <Panel><p className="text-slate-400">Choose your options and press Generate.</p></Panel> :
      <div className="space-y-4">
        <Panel>
          <div className="flex flex-wrap items-center gap-4">
            <Flag flag={preview.identity.flag} width={120} /><CoatOfArms flag={preview.identity.flag} animal={preview.identity.animal} size={70} />
            <div className="flex-1"><h2 className="text-2xl text-amber-200">{preview.identity.name}</h2><i>"{preview.identity.motto}"</i>
              <div className="text-xs text-slate-400">{GOVS[preview.government].label} · {preview.identity.location} · seed {preview.params.seed}</div></div>
            <button className="btn btn-on !text-base" onClick={() => onStart(preview)}>Take office</button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3">
            <Stat label="Capital" value={preview.regions[0].city} /><Stat label="Population" value={people(popOf(preview))} />
            <Stat label="Area" value={`${preview.identity.area.toLocaleString()} km²`} /><Stat label="GDP" value={money(gdpOf(preview), preview.identity.symbol)} />
            <Stat label="Year" value={preview.params.startYear} /><Stat label="Currency" value={preview.identity.currency} />
            <Stat label="Language" value={preview.identity.language} /><Stat label="Neighbours" value={preview.neighbours.map(n => n.name).join(", ")} />
          </div>
          <p className="text-xs mt-2">National animal: {preview.identity.animal} · Anthem: "{preview.identity.anthem}"</p>
        </Panel>
        <Panel>
          <div className="flex flex-wrap gap-1 mb-2">{LAYERS.map(l => <button key={l} className={`btn capitalize ${layer === l ? "btn-on" : ""}`} onClick={() => setLayer(l)}>{l}</button>)}</div>
          <MapView game={preview} layer={layer} />
        </Panel>
      </div>}
  </div>);
}