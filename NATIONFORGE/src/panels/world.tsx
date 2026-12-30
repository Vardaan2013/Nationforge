import { useGame } from "../store";
import { Bar, Panel, Slider, Stat, money } from "../ui/kit";
import { ACHIEVEMENTS, GOVS, ORGS, RESOURCE_INFO, TECHS, popOf } from "../game/data";
import { diplomacy, joinOrg, startResearch } from "../game/actions";
import { dateOf } from "../game/engine";

export function Research() {
  const { game: g, act } = useGame();
  const cats = [...new Set(TECHS.map(t => t.cat))];
  return (<div>
    <Panel className="mb-3"><Slider label="Research funding (% of GDP)" value={g.econ.budget.research} min={0} max={8} step={0.25} onChange={v => act(d => { d.econ.budget.research = v; })} />
      <p className="text-xs">Universities, research centres and education add research speed. Progress is kept if you switch projects.</p></Panel>
    <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-3">{cats.map(c => <Panel key={c} title={c}>
      {TECHS.filter(t => t.cat === c).map(t => {
        const done = g.research.done.includes(t.id), active = g.research.active === t.id;
        const open = t.pre.every(x => g.research.done.includes(x));
        return <div key={t.id} className={`border rounded p-2 mb-2 text-xs ${done ? "border-emerald-500 bg-emerald-900/20" : active ? "border-cyan-400" : "border-slate-700"}`}>
          <b>{t.name}</b>
          {t.pre.length > 0 && <div className="text-slate-400">Requires {t.pre.map(x => TECHS.find(y => y.id === x)!.name).join(", ")}</div>}
          <div className="text-cyan-300">{Object.keys(t.mods).map(k => k.replace("growth_", "").replace(/T$/, "")).join(", ")}</div>
          {done ? <div className="text-emerald-300">Complete</div> : <>
            <Bar label={`Cost ${t.cost}`} value={(g.research.progress[t.id] || 0) / t.cost * 100} />
            <button className="btn" disabled={!open || active} onClick={() => act(d => startResearch(d, t.id))}>{active ? "In progress" : open ? "Research" : "Locked"}</button></>}
        </div>;
      })}
    </Panel>)}</div>
  </div>);
}

export function Diplomacy() {
  const { game: g, act } = useGame();
  const actions: [string, string][] = [["embassy","Embassy"],["envoy","Send envoy"],["trade","Trade deal"],["pact","Treaty"],["alliance","Alliance"],["swap","Exchange resources"],["denounce","Denounce"]];
  return (<div className="space-y-3">
    <div className="grid lg:grid-cols-2 gap-3">{g.neighbours.map((n, i) => <Panel key={i} title={n.name}>
      <div className="grid grid-cols-3 gap-2 text-xs mb-2">
        <Stat label="Government" value={<span className="text-xs">{GOVS[n.government].label}</span>} />
        <Stat label="Economy" value={money(n.gdp)} /><Stat label="Military" value={n.military.toFixed(0)} />
      </div>
      <p className="text-xs mb-1">Resources: {n.resources.map(r => RESOURCE_INFO[r].label).join(", ")}</p>
      <Bar label={`Relations (${n.relation.toFixed(0)})`} value={(n.relation + 100) / 2} />
      <p className="text-xs text-cyan-300 mb-2">{[n.embassy && "Embassy", n.trade && "Trade", n.pact && "Non-aggression", n.alliance && "Allied"].filter(Boolean).join(" · ") || "No formal ties"}</p>
      <div className="flex flex-wrap gap-1">{actions.map(([a, l]) => <button key={a} className="btn" onClick={() => act(d => diplomacy(d, i, a))}>{l}</button>)}</div>
    </Panel>)}</div>
    <Panel title="International organisations">
      {ORGS.map(o => <div key={o.id} className="flex justify-between items-center text-sm border-b border-slate-800 py-1">
        <span>{o.name} <span className="text-xs text-slate-400">needs {o.need} embassies · dues {o.fee}% GDP · {Object.keys(o.mods).map(k => k.replace(/T$/, "")).join(", ")}</span></span>
        <button className={`btn ${g.orgs.includes(o.id) ? "btn-on" : ""}`} onClick={() => act(d => joinOrg(d, o.id))}>{g.orgs.includes(o.id) ? "Leave" : "Join"}</button></div>)}
      <p className="text-xs mt-2">Agreements signed: {g.counters.treaties} · crises resolved peacefully: {g.counters.crisesResolved}</p>
    </Panel>
  </div>);
}

export function Defence() {
  const { game: g, act } = useGame();
  const d = g.defence;
  return (<div className="grid lg:grid-cols-2 gap-3">
    <Panel title="National security">
      <Bar label="National security" value={d.security} /><Bar label="Readiness" value={d.readiness} /><Bar label="Equipment" value={d.equipment} />
      <Bar label="Border security" value={d.border} /><Bar label="Emergency preparedness" value={d.preparedness} />
      <p className="text-xs text-slate-400">Preparedness reduces disaster damage. Alliances raise security; hostile neighbours lower it.</p>
    </Panel>
    <Panel title="Resourcing">
      <Slider label="Defence budget (% of GDP)" value={g.econ.budget.defence} min={0} max={8} step={0.25} onChange={v => act(x => { x.econ.budget.defence = v; })} />
      <Slider label="Personnel" unit="k" value={+d.personnel.toFixed(1)} min={0} max={Math.ceil(popOf(g) * 15)} step={0.1} onChange={v => act(x => { x.defence.personnel = v; })} />
      <p className="text-xs mb-2">Larger forces secure borders but spread funding thinner and can be unpopular.</p>
      <h4 className="text-xs text-amber-200">Budget allocation (relative weights)</h4>
      {(Object.keys(d.alloc) as (keyof typeof d.alloc)[]).map(k => <Slider key={k} label={k === "emergency" ? "emergency preparedness" : k} unit="" value={d.alloc[k]} min={0} max={50} step={5} onChange={v => act(x => { x.defence.alloc[k] = v; })} />)}
    </Panel>
  </div>);
}

export function Achievements() {
  const { game: g } = useGame();
  return (<div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">{ACHIEVEMENTS.map(a => {
    const got = g.achievements[a.id];
    return <Panel key={a.id} title={a.name} className={got !== undefined ? "!border-amber-300" : ""}>
      <p className="text-xs mb-2">{a.desc}</p>
      <Bar label={got !== undefined ? `Unlocked ${dateOf(g, got)}` : "Progress %"} value={got !== undefined ? 100 : Math.max(0, Math.min(1, a.progress(g))) * 100} />
    </Panel>;
  })}</div>);
}