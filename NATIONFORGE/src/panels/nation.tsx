import { useState } from "react";
import { useGame } from "../store";
import { MapView, LAYERS, type Layer } from "../ui/MapView";
import { Bar, Panel, Stat, money, people } from "../ui/kit";
import { BUILDINGS, GOVS, MEASURES, MINISTRIES, RESOURCE_INFO, TECHS, gdpOf, popOf } from "../game/data";
import { appoint, build, campaign, cancelProject, investRegion, quote, toggleMeasure } from "../game/actions";
import { dateOf } from "../game/engine";
import { voteShare } from "../game/events";
import { CoatOfArms, Flag } from "../ui/Flag";
import { EMBLEMS, LAYOUTS } from "../game/world";
import type { Priority } from "../game/types";

export function Overview() {
  const { game: g } = useGame();
  const e = g.econ, tech = TECHS.find(t => t.id === g.research.active);
  return (<div className="grid lg:grid-cols-3 gap-3">
    <Panel title="National situation" className="lg:col-span-2">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Real growth" value={(e.growth * 100).toFixed(1) + "%"} tone={e.growth > 0 ? "good" : "bad"} />
        <Stat label="Inflation" value={e.inflation.toFixed(1) + "%"} tone={e.inflation < 6 ? "good" : "bad"} />
        <Stat label="Unemployment" value={e.unemployment.toFixed(1) + "%"} tone={e.unemployment < 9 ? "good" : "bad"} />
        <Stat label="Debt / GDP" value={(e.debt / gdpOf(g) * 100).toFixed(0) + "%"} tone={e.debt < gdpOf(g) * 0.7 ? "good" : "bad"} />
        <Stat label="Budget balance" value={money(e.revenue - e.expenditure, g.identity.symbol)} tone={e.revenue >= e.expenditure ? "good" : "bad"} />
        <Stat label="Trade balance" value={money(e.exports - e.imports, g.identity.symbol)} />
        <Stat label="Security" value={g.defence.security.toFixed(0)} />
        <Stat label="Next election" value={GOVS[g.government].election ? `${g.politics.nextElection} mo` : "None"} />
      </div>
      <div className="mt-3"><MapView game={g} layer="political" height={340} /></div>
    </Panel>
    <div className="space-y-3">
      <Panel title="Active projects">
        {!g.projects.length && !tech && <p className="text-xs text-slate-400">Nothing under way.</p>}
        {g.projects.map(p => <Bar key={p.id} label={`${BUILDINGS.find(b => b.id === p.type)!.name} · ${p.left} mo`} value={(1 - p.left / p.total) * 100} />)}
        {tech && <Bar label={`Research: ${tech.name}`} value={(g.research.progress[tech.id] || 0) / tech.cost * 100} />}
      </Panel>
      <Panel title="Ongoing effects">
        {!g.timed.length && <p className="text-xs text-slate-400">None.</p>}
        {g.timed.map((t, i) => <div key={i} className="text-xs flex justify-between"><span>{t.label}</span><span>{t.months} mo</span></div>)}
      </Panel>
      <Panel title="National wire"><div className="max-h-72 overflow-auto text-xs space-y-1">
        {g.news.map((n, i) => <div key={i} className={n.tone === "good" ? "text-emerald-300" : n.tone === "bad" ? "text-rose-300" : ""}>
          <span className="text-slate-500">{dateOf(g, n.month)}</span> {n.text}</div>)}
      </div></Panel>
    </div>
  </div>);
}

export function MapPanel() {
  const { game: g, act } = useGame();
  const [layer, setLayer] = useState<Layer>("political");
  const [region, setRegion] = useState(0);
  const [type, setType] = useState("");
  const r = g.regions[region];
  const q = type ? quote(g, type) : null;
  return (<div className="grid xl:grid-cols-[1fr_320px] gap-3">
    <Panel>
      <div className="flex flex-wrap gap-1 mb-2">{LAYERS.map(l => <button key={l} className={`btn capitalize ${layer === l ? "btn-on" : ""}`} onClick={() => setLayer(l)}>{l}</button>)}</div>
      {type && <div className="text-sm text-amber-200 mb-1">Click the map to site: {q!.def.name}</div>}
      <MapView game={g} layer={layer} selected={region} height={600} onPick={cell => {
        import("../game/mapgen").then(({ getMap }) => {
          const k = getMap(g.params).region[cell];
          if (k >= 0) setRegion(k);
          if (type) act(d => build(d, type, cell));
        });
      }} />
    </Panel>
    <div className="space-y-3">
      <Panel title="Construction">
        <select className="w-full mb-2" value={type} onChange={e => { setType(e.target.value); if (e.target.value) setLayer("infrastructure"); }}>
          <option value="">Select mode (no building)</option>{BUILDINGS.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        {q && <div className="text-xs space-y-1">
          <div>{q.def.desc}</div>
          <div>Total {money(q.total, g.identity.symbol)} · now {money(q.upfront, g.identity.symbol)} · {q.def.months} months</div>
          <div>Needs iron {q.iron.toFixed(0)} (stock {g.resources.iron.stock.toFixed(0)}), timber {q.timber.toFixed(0)} (stock {g.resources.timber.stock.toFixed(0)})</div>
          {q.shortfall > 0 && <div className="text-rose-300">Import surcharge {money(q.shortfall, g.identity.symbol)}</div>}
          <div>Upkeep about {money(q.def.cost * gdpOf(g) / 30000 * 0.02, g.identity.symbol)} a year</div>
        </div>}
        {g.projects.map(p => <div key={p.id} className="flex justify-between items-center text-xs mt-1">
          <span>{BUILDINGS.find(b => b.id === p.type)!.name}, {g.regions[p.region].city} ({p.left} mo)</span>
          <button className="btn" onClick={() => act(d => cancelProject(d, p.id))}>Cancel</button></div>)}
      </Panel>
      <Panel title="Region">
        <select className="w-full mb-2" value={region} onChange={e => setRegion(+e.target.value)}>{g.regions.map((x, i) => <option key={i} value={i}>{x.name}</option>)}</select>
        <label className="text-xs">Region name<input className="w-full mb-1" value={r.name} maxLength={40} onChange={e => act(d => { d.regions[region].name = e.target.value; })} /></label>
        <label className="text-xs">{region ? "City" : "Capital city"}<input className="w-full mb-2" value={r.city} maxLength={24} onChange={e => act(d => { d.regions[region].city = e.target.value; })} /></label>
        <div className="grid grid-cols-2 gap-2">
          <Stat label="Population" value={people(popOf(g) * r.share)} />
          <Stat label="Output" value={money(gdpOf(g) * r.share * (0.5 + r.development / 100) / g.regions.reduce((a, x) => a + x.share * (0.5 + x.development / 100), 0), g.identity.symbol)} />
          <Stat label="Terrain" value={r.terrain} /><Stat label="Coast / river" value={`${r.coastal ? "Yes" : "No"} / ${r.river ? "Yes" : "No"}`} />
        </div>
        <Bar label="Development" value={r.development} />
        <p className="text-xs">Resources: {r.resources.map(k => RESOURCE_INFO[k].label).join(", ") || "none"}</p>
        <p className="text-xs mb-2">Infrastructure: {g.buildings.filter(b => b.region === region).map(b => `${BUILDINGS.find(d => d.id === b.type)!.name} ${b.level}`).join(", ") || "basic only"}</p>
        <label className="text-xs">Priority <select value={r.priority} onChange={e => act(d => { d.regions[region].priority = e.target.value as Priority; })}>
          {["none","industry","agriculture","services","environment"].map(p => <option key={p}>{p}</option>)}</select></label>
        <div className="flex gap-1 mt-2">
          <button className="btn" onClick={() => act(d => investRegion(d, region, "zones"))}>Industrial zone {r.zones}/3 ({money(gdpOf(g) * 0.012)})</button>
          <button className="btn" onClick={() => act(d => investRegion(d, region, "serviceLevel"))}>Services {r.serviceLevel}/3 ({money(gdpOf(g) * 0.008)})</button>
        </div>
      </Panel>
    </div>
  </div>);
}

export function Government() {
  const { game: g, act } = useGame();
  const p = g.politics;
  return (<div className="grid lg:grid-cols-2 gap-3">
    <Panel title={GOVS[g.government].label}>
      <p className="text-xs mb-2">{GOVS[g.government].desc}</p>
      <Bar label="Public approval" value={p.approval} /><Bar label="Political stability" value={p.stability} />
      <Bar label="Government legitimacy" value={p.legitimacy} /><Bar label="Institutional strength" value={p.institutions} />
      <Bar label="Election support" value={voteShare(g)} /><Bar label="Corruption index" value={p.corruption} invert />
    </Panel>
    <Panel title="Political parties">
      {p.parties.map((x, i) => <Bar key={x.name} label={`${x.name} (${x.ideology})${i ? "" : " — governing"}`} value={x.support} />)}
      {GOVS[g.government].election > 0 && <button className="btn mt-2" onClick={() => act(campaign)}>Campaign (0.2% GDP) · bonus +{p.campaign}</button>}
    </Panel>
    <Panel title="Cabinet" className="lg:col-span-2">
      <div className="grid md:grid-cols-3 gap-2">{Object.entries(MINISTRIES).map(([k, label]) => <div key={k} className="text-xs border border-slate-700 rounded p-2">
        <b>{label}</b><div>{p.cabinet[k] ? `${p.cabinet[k]!.name} · skill ${p.cabinet[k]!.skill} · integrity ${p.cabinet[k]!.integrity}` : "Vacant"}</div>
        <select className="w-full" value="" onChange={e => act(d => appoint(d, k, +e.target.value))}>
          <option value="">Appoint (6 capital)…</option>
          {p.candidates.map((c, i) => <option key={c.name + i} value={i}>{c.name} S{c.skill} I{c.integrity}</option>)}</select>
      </div>)}</div>
    </Panel>
    {(["policy","law"] as const).map(kind => <Panel key={kind} title={kind === "policy" ? "Government policies" : "National laws"}>
      {MEASURES.filter(m => m.kind === kind).map(m => {
        const on = p.measures.includes(m.id);
        return <div key={m.id} className="flex gap-2 items-center border-b border-slate-800 py-1">
          <div className="flex-1 text-xs"><b className={on ? "text-cyan-300" : ""}>{m.name}</b>
            <div className="text-slate-400">{m.desc}{m.mods.spendPct ? ` Cost ${m.mods.spendPct}% GDP/yr.` : ""}</div></div>
          <button className={`btn ${on ? "btn-on" : ""}`} onClick={() => act(d => toggleMeasure(d, m.id))}>
            {on ? "Repeal" : "Enact"} ({Math.round(m.cost * GOVS[g.government].change * (on ? 0.6 : 1))})</button>
        </div>;
      })}
    </Panel>)}
  </div>);
}

export function Identity() {
  const { game: g, act } = useGame();
  const id = g.identity, f = id.flag;
  const field = (key: "name"|"motto"|"language"|"currency"|"animal"|"anthem"|"leader", label: string) => (
    <label className="block text-xs mb-1">{label}<input className="w-full" value={id[key]} maxLength={70} onChange={e => act(d => { d.identity[key] = e.target.value; })} /></label>);
  return (<div className="grid lg:grid-cols-2 gap-3">
    <Panel title="Flag and arms">
      <div className="flex gap-4 items-center mb-3"><Flag flag={f} width={240} /><CoatOfArms flag={f} animal={id.animal} /></div>
      <div className="flex flex-wrap gap-2 items-center text-xs">
        <label>Layout <select value={f.layout} onChange={e => act(d => { d.identity.flag.layout = e.target.value; })}>{LAYOUTS.map(x => <option key={x}>{x}</option>)}</select></label>
        <label>Emblem <select value={f.emblem} onChange={e => act(d => { d.identity.flag.emblem = e.target.value; })}>{EMBLEMS.map(x => <option key={x}>{x}</option>)}</select></label>
        {f.colors.map((c, i) => <input key={i} type="color" title={`National colour ${i + 1}`} value={c} onChange={e => act(d => { d.identity.flag.colors[i] = e.target.value; })} />)}
      </div>
    </Panel>
    <Panel title="National identity">
      {field("name", "Country name")}{field("leader", "Head of state")}{field("motto", "Motto")}{field("language", "Official language")}
      {field("currency", "Currency")}{field("animal", "National animal")}{field("anthem", "Anthem title")}
      <p className="text-xs text-slate-400">{id.area.toLocaleString()} km² · {id.location} · seed {g.params.seed}</p>
    </Panel>
  </div>);
}