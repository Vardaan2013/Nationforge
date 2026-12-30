import { useState } from "react";
import { Area, AreaChart, Bar as RBar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useGame } from "../store";
import { Bar, Panel, Slider, Stat, money, people } from "../ui/kit";
import { RESOURCE_INFO, gdpOf, popOf } from "../game/data";
import { RES, SECTORS, type Sector, type Snap } from "../game/types";
import { borrow, repay, sellStock, setExtraction } from "../game/actions";
import { connectivity, dateOf, demand, snapshot } from "../game/engine";

const tip = { contentStyle: { background: "#071222", border: "1px solid #d4af55", fontSize: 12 } };

export function Economy() {
  const { game: g, act } = useGame();
  const e = g.econ, gdp = gdpOf(g), sym = g.identity.symbol;
  return (<div className="grid lg:grid-cols-3 gap-3">
    <Panel title="Accounts (annual, constant prices)" className="lg:col-span-3">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Stat label="GDP" value={money(gdp, sym)} /><Stat label="GDP per capita" value={sym + Math.round(gdp / popOf(g)).toLocaleString()} />
        <Stat label="Revenue" value={money(e.revenue, sym)} /><Stat label="Expenditure" value={money(e.expenditure, sym)} />
        <Stat label="Balance" value={money(e.revenue - e.expenditure, sym)} tone={e.revenue >= e.expenditure ? "good" : "bad"} />
        <Stat label="National debt" value={money(e.debt, sym)} /><Stat label="Exports" value={money(e.exports, sym)} />
        <Stat label="Imports" value={money(e.imports, sym)} /><Stat label="Currency index" value={e.currency.toFixed(1)} />
        <Stat label="Output gap" value={(e.gap * 100).toFixed(1) + "%"} />
      </div>
      <div className="flex gap-2 mt-3"><button className="btn" onClick={() => act(borrow)}>Issue bonds (+5% GDP)</button><button className="btn" onClick={() => act(repay)}>Repay debt</button></div>
    </Panel>
    <Panel title="Taxation, rates and trade">
      {(["income","corporate","consumption","tariff"] as const).map(k => <Slider key={k} label={k === "tariff" ? "import tariff" : k + " tax"} value={e.taxes[k]} min={0} max={k === "tariff" ? 30 : 55} step={1} onChange={v => act(d => { d.econ.taxes[k] = v; })} />)}
      <Slider label="Policy interest rate" value={e.rate} min={0} max={25} step={0.25} onChange={v => act(d => { d.econ.rate = v; })} />
      <label className="flex gap-2 text-xs"><input type="checkbox" checked={e.importCurb} onChange={x => act(d => { d.econ.importCurb = x.target.checked; })} />Import quotas (fewer imports, protects jobs)</label>
      <label className="flex gap-2 text-xs"><input type="checkbox" checked={e.exportPromo} onChange={x => act(d => { d.econ.exportPromo = x.target.checked; })} />Export promotion (0.3% GDP)</label>
    </Panel>
    <Panel title="National budget (% of GDP)">
      {Object.entries(e.budget).map(([k, v]) => <Slider key={k} label={k} value={v} min={0} max={k === "welfare" || k === "health" || k === "education" || k === "infrastructure" ? 12 : 8} step={0.25} onChange={n => act(d => { d.econ.budget[k] = n; })} />)}
      <p className="text-xs text-cyan-200">Total {Object.values(e.budget).reduce((a, b) => a + b, 0).toFixed(2)}% plus policies, subsidies, interest and upkeep.</p>
    </Panel>
    <Panel title="Industry">
      <label className="text-xs">Subsidised sector <select value={e.subsidy.sector} onChange={x => act(d => { d.econ.subsidy.sector = x.target.value as Sector; })}>{SECTORS.map(s => <option key={s}>{s}</option>)}</select></label>
      <Slider label="Subsidy (% of GDP)" value={e.subsidy.pct} min={0} max={3} step={0.25} onChange={v => act(d => { d.econ.subsidy.pct = v; })} />
      <ResponsiveContainer width="100%" height={260}>
        <BarChart layout="vertical" data={SECTORS.map(s => ({ name: s, value: Math.round(e.sectors[s]) }))}>
          <XAxis type="number" hide /><YAxis type="category" dataKey="name" width={90} tick={{ fill: "#cbd5e1", fontSize: 11 }} />
          <Tooltip {...tip} /><RBar dataKey="value" fill="#6f9a62" isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </Panel>
  </div>);
}

export function Population() {
  const { game: g, act } = useGame();
  const s = g.social, total = popOf(g), need = demand(g);
  const invest = (k: string, label: string) => <Slider label={label} value={g.econ.budget[k]} min={0} max={12} step={0.25} onChange={v => act(d => { d.econ.budget[k] = v; })} />;
  return (<div className="grid lg:grid-cols-3 gap-3">
    <Panel title="Demography (simplified model)">
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Population" value={people(total)} /><Stat label="Workforce" value={people(g.pop.adult * 0.68)} />
        <Stat label="Birth rate /1000" value={s.birth.toFixed(1)} /><Stat label="Death rate /1000" value={s.death.toFixed(1)} />
        <Stat label="Natural growth" value={((s.birth - s.death) / 10).toFixed(2) + "%"} /><Stat label="Life expectancy" value={s.life.toFixed(1)} />
      </div>
      <ResponsiveContainer width="100%" height={180}>
        <BarChart data={[{ n: "0–14", v: +g.pop.young.toFixed(2) }, { n: "15–64", v: +g.pop.adult.toFixed(2) }, { n: "65+", v: +g.pop.senior.toFixed(2) }]}>
          <XAxis dataKey="n" tick={{ fill: "#cbd5e1" }} /><YAxis tick={{ fill: "#94a3b8", fontSize: 10 }} /><Tooltip {...tip} /><RBar dataKey="v" name="millions" fill="#22d3ee" isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </Panel>
    <Panel title="Living conditions">
      <Bar label="Urbanisation %" value={s.urban} /><Bar label="Education" value={s.edu} /><Bar label="Healthcare" value={s.health} />
      <Bar label="Environment" value={s.env} /><Bar label="Connectivity" value={connectivity(g)} />
      <Bar label="Housing coverage %" value={Math.min(100, s.housing / total * 100)} />
      <Bar label="Energy supply vs demand %" value={Math.min(100, g.econ.energy / need.energy * 100)} />
      <Bar label="Water supply vs demand %" value={Math.min(100, g.econ.water / need.water * 100)} />
    </Panel>
    <Panel title="Invest in people">
      {invest("education", "Education")}{invest("health", "Hospitals and care")}{invest("infrastructure", "Transport and utilities")}{invest("welfare", "Welfare")}
      <p className="text-xs text-slate-400">Build housing, hospitals and universities on the Map. Employment programmes, public transport and family support are under Government.</p>
      <h4 className="text-xs text-amber-200 mt-3">Population by region</h4>
      {g.regions.map((r, i) => <div key={i} className="flex justify-between text-xs"><span>{r.name}</span><span>{people(total * r.share)}</span></div>)}
    </Panel>
  </div>);
}

export function Resources() {
  const { game: g, act } = useGame();
  return (<Panel title="Natural resources (annual units)">
    <div className="overflow-x-auto"><table className="w-full text-xs">
      <thead className="text-slate-400 text-left"><tr>{["Resource","Reserves","Production","Consumption","Stockpile","Price","Export value","Share of GDP","Capacity","Surplus"].map(h => <th key={h} className="p-1">{h}</th>)}</tr></thead>
      <tbody>{RES.map(k => {
        const r = g.resources[k], info = RESOURCE_INFO[k];
        return <tr key={k} className="border-t border-slate-800">
          <td className="p-1"><i className="inline-block w-2 h-2 mr-1 rounded-full" style={{ background: info.color }} />{info.label}</td>
          <td>{info.renew ? "Renewable" : r.reserves.toFixed(0)}</td><td>{r.production.toFixed(0)}</td>
          <td className={r.production < r.consumption ? "text-rose-300" : ""}>{r.consumption.toFixed(0)}</td>
          <td>{r.stock.toFixed(0)} <button className="btn !py-0" onClick={() => act(d => sellStock(d, k))}>Sell ½</button></td>
          <td>{r.price.toFixed(1)}</td><td>{money(r.value, g.identity.symbol)}</td><td>{(r.value / gdpOf(g) * 100).toFixed(1)}%</td>
          <td className="whitespace-nowrap"><button className="btn !py-0" onClick={() => act(d => setExtraction(d, k, -1))}>−</button> {r.level} <button className="btn !py-0" onClick={() => act(d => setExtraction(d, k, 1))}>+</button></td>
          <td><button className="btn !py-0" onClick={() => act(d => { d.resources[k].export = !r.export; })}>{r.export ? "Export" : "Stockpile"}</button></td>
        </tr>;
      })}</tbody>
    </table></div>
    <p className="text-xs text-slate-400 mt-2">Raising capacity costs money. Heavy reliance on one export exposes you to price swings.</p>
  </Panel>);
}

const CHARTS: [keyof Snap, string, string][] = [
  ["gdp","GDP","#d4af55"],["growth","GDP growth %","#34d399"],["pop","Population (M)","#22d3ee"],["inflation","Inflation %","#fb7185"],
  ["unemployment","Unemployment %","#f97316"],["revenue","Government revenue","#a3e635"],["spending","Government spending","#f472b6"],
  ["debt","Government debt","#f87171"],["production","Resource output value","#c084fc"],["education","Education","#60a5fa"],
  ["health","Healthcare","#2dd4bf"],["approval","Public approval","#fbbf24"],["environment","Environment","#4ade80"],
];
export function Statistics() {
  const { game: g } = useGame();
  const [range, setRange] = useState(0);
  const all = [...g.history, ...(g.history.at(-1)?.month === g.month ? [] : [snapshot(g)])];
  const data = all.filter(h => !range || h.month >= g.month - range).map(h => ({ ...h, date: dateOf(g, h.month) }));
  return (<div className="space-y-3">
    <div className="flex gap-1">{[[60,"5 years"],[240,"20 years"],[0,"All"]].map(([v, l]) => <button key={l} className={`btn ${range === v ? "btn-on" : ""}`} onClick={() => setRange(v as number)}>{l}</button>)}</div>
    <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">{CHARTS.map(([key, label, color], i) => <Panel key={key} title={label}>
      <ResponsiveContainer width="100%" height={150}>
        {i % 3 === 0 ? <AreaChart data={data}><XAxis dataKey="date" tick={{ fontSize: 9 }} /><YAxis tick={{ fontSize: 9 }} width={45} /><Tooltip {...tip} />
          <Area dataKey={key} stroke={color} fill={color} fillOpacity={0.2} isAnimationActive={false} /></AreaChart>
          : <LineChart data={data}><CartesianGrid stroke="#1e3353" /><XAxis dataKey="date" tick={{ fontSize: 9 }} /><YAxis tick={{ fontSize: 9 }} width={45} domain={["auto","auto"]} /><Tooltip {...tip} />
          <Line dataKey={key} stroke={color} dot={data.length < 2} isAnimationActive={false} /></LineChart>}
      </ResponsiveContainer>
    </Panel>)}</div>
    <Panel title="Annual national reports">
      {!g.reports.length && <p className="text-xs text-slate-400">The first report arrives after 12 months.</p>}
      {g.reports.map(r => <details key={r.year} className="mb-1"><summary className="cursor-pointer serif">State of the Nation, {r.year}</summary>
        <ul className="text-xs list-disc ml-5">{r.text.map(t => <li key={t}>{t}</li>)}</ul></details>)}
    </Panel>
  </div>);
}