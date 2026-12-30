import { Rng, clamp } from "./rng";
import { ACHIEVEMENTS, BUILDINGS, GOVS, MEASURES, ORGS, RESOURCE_INFO, TECHS, gdpOf, popOf } from "./data";
import { RES, SECTORS, type Game, type Mods, type News, type Snap } from "./types";
import { rollEvents } from "./events";
import { candidates } from "./world";

export const news = (g: Game, text: string, tone: News["tone"] = "info") => {
  g.news.unshift({ month: g.month, text, tone });
  if (g.news.length > 80) g.news.pop();
};
export const dateOf = (g: Game, month = g.month) =>
  `${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][month % 12]} ${g.params.startYear + Math.floor(month / 12)}`;

/** Every bonus or penalty (government, laws, buildings, tech, ministers, events) flows through here. */
export function collectMods(g: Game): Mods {
  const out: Mods = {};
  const add = (m: Mods, k = 1) => { for (const key in m) out[key] = (out[key] || 0) + m[key] * k; };
  add(GOVS[g.government].mods);
  MEASURES.filter(m => g.politics.measures.includes(m.id)).forEach(m => add(m.mods));
  // Diminishing returns: repeated buildings of one type add less each time.
  const levels: Record<string, number> = {};
  for (const b of g.buildings) levels[b.type] = (levels[b.type] || 0) + b.level;
  for (const def of BUILDINGS) {
    const n = levels[def.id] || 0; if (!n) continue;
    const linear = "energy" in def.mods || "water" in def.mods || "housing" in def.mods;
    add(def.mods, linear ? n : Math.min(n, 4) + Math.max(0, n - 4) * 0.35);
  }
  TECHS.filter(t => g.research.done.includes(t.id)).forEach(t => add(t.mods));
  ORGS.filter(o => g.orgs.includes(o.id)).forEach(o => { add(o.mods); add({ spendPct: o.fee }); });
  g.timed.forEach(t => add(t.mods));
  const c = g.politics.cabinet, v = (k: string) => c[k] ? (c[k]!.skill - 50) / 50 : -0.2;
  add({ revenueMult: v("finance") * 0.04, stability: v("interior") * 5, diplomacy: v("foreign"),
    readiness: v("defence") * 8, eduT: v("education") * 4, healthT: v("health") * 4 });
  const ints = Object.values(c).filter(Boolean).map(x => x!.integrity);
  if (ints.length) add({ corruptionT: (50 - ints.reduce((a, b) => a + b, 0) / ints.length) / 5 });
  return out;
}

export const snapshot = (g: Game): Snap => ({
  month: g.month, gdp: Math.round(gdpOf(g)), pop: +popOf(g).toFixed(3), inflation: +g.econ.inflation.toFixed(2),
  unemployment: +g.econ.unemployment.toFixed(2), revenue: Math.round(g.econ.revenue), spending: Math.round(g.econ.expenditure),
  debt: Math.round(g.econ.debt), production: Math.round(RES.reduce((a, k) => a + g.resources[k].production * g.resources[k].price, 0)),
  education: +g.social.edu.toFixed(1), health: +g.social.health.toFixed(1), approval: +g.politics.approval.toFixed(1),
  growth: +(g.econ.growth * 100).toFixed(2), environment: +g.social.env.toFixed(1),
});

export function connectivity(g: Game, mods = collectMods(g)) {
  return clamp(15 + (g.gdp0 / g.pop0 > 20000 ? 25 : g.gdp0 / g.pop0 > 7000 ? 12 : 0) + (mods.connectivity || 0) + (g.econ.budget.infrastructure - 3) * 3);
}

export function demand(g: Game) {
  return { energy: 100 * Math.pow(gdpOf(g) / g.gdp0, 0.55), water: 100 * Math.pow(popOf(g) / g.pop0, 0.9) };
}

/** Advance exactly one month. Mutates g. */
export function tick(g: Game) {
  const rng = new Rng(g.rng);
  const e = g.econ, s = g.social, pol = g.politics;
  const mods = collectMods(g), md = (k: string) => mods[k] || 0;
  const gdpBefore = gdpOf(g), popBefore = popOf(g);
  const perCap = gdpBefore / popBefore;
  g.month++;

  // ---- Construction ----
  for (const p of g.projects) {
    p.left--;
    if (p.left <= 0) {
      const ex = g.buildings.find(b => b.type === p.type && b.region === p.region);
      if (ex) ex.level++; else g.buildings.push({ type: p.type, region: p.region, cell: p.cell, level: 1 });
      news(g, `${BUILDINGS.find(b => b.id === p.type)!.name} completed in ${g.regions[p.region].name}.`, "good");
    }
  }
  const construction = g.projects.reduce((a, p) => a + p.monthly, 0);
  g.projects = g.projects.filter(p => p.left > 0);

  // ---- Resources: production, stockpiles, trade values, price random walk ----
  let resExports = 0, resImports = 0, royalties = 0, topExport = 0;
  const scale = gdpBefore / 30000, scale0 = g.gdp0 / 30000;
  const plants = (t: string) => g.buildings.filter(b => b.type === t).reduce((a, b) => a + b.level, 0);
  for (const k of RES) {
    const r = g.resources[k], info = RESOURCE_INFO[k];
    r.price = Math.max(info.price * 0.4, Math.min(info.price * 2.5, r.price * (1 + rng.range(-0.035, 0.035)) + (info.price - r.price) * 0.02));
    let cons = info.cons * scale;
    if (k === "coal" || k === "gas") cons += plants("thermal") * 8 * scale0;
    if (k === "uranium") cons += plants("nuclear") * 3 * scale0;
    r.consumption = cons;
    let prod = r.level * info.cap * scale0 * (k === "farmland" ? 1 + (s.edu - 50) / 200 : 1);
    if (!info.renew) { prod = Math.min(prod, r.reserves * 12); r.reserves = Math.max(0, r.reserves - prod / 12); }
    else prod = Math.min(prod, r.reserves * scale0);
    r.production = prod;
    let net = (prod - cons) / 12;
    r.value = 0;
    if (net < 0) {
      const draw = Math.min(r.stock, -net); r.stock -= draw; net += draw;
      resImports += -net * r.price * 12;
    } else if (r.export) { r.value = net * 12 * r.price; resExports += r.value; }
    else r.stock = Math.min(r.stock + net, cons * 3 + info.cap * scale0 * 5);
    royalties += prod * r.price * 0.15;
    topExport = Math.max(topExport, r.value);
    if (!info.renew && r.level > 0 && r.reserves <= 0) { r.level = 0; news(g, `${info.label} reserves are exhausted.`, "bad"); }
  }
  const dependence = topExport / gdpBefore;

  // ---- Infrastructure balances ----
  const need = demand(g);
  e.energy = 112 + md("energy") + (e.budget.infrastructure - 3) * 4 + g.resources.oil.level;
  e.water = 112 + md("water") + (e.budget.infrastructure - 3) * 3;
  const energyShort = Math.max(0, 1 - e.energy / need.energy), waterShort = Math.max(0, 1 - e.water / need.water);
  const conn = connectivity(g, mods);

  // ---- Trade and currency ----
  const partners = g.neighbours.filter(n => n.trade).length;
  const openness = 0.2 + partners * 0.018 + md("trade") + (e.exportPromo ? 0.015 : 0);
  e.exports = gdpBefore * openness * (1 + (100 - e.currency) / 150) * (1 - e.taxes.tariff / 200) + resExports;
  e.imports = gdpBefore * (0.2 + partners * 0.015 - e.taxes.tariff / 500 - (e.importCurb ? 0.03 : 0)) * (e.currency / 100) + resImports;
  const tradeRatio = (e.exports - e.imports) / gdpBefore;
  const debtRatio = e.debt / gdpBefore;
  e.currency = clamp(e.currency + tradeRatio * 1.5 + (e.rate - e.inflation - 2) * 0.08 - Math.max(0, e.inflation - 5) * 0.06
    - Math.max(0, debtRatio - 0.9) * 0.5 + (100 - e.currency) * 0.02 + rng.range(-0.3, 0.3), 30, 170);

  // ---- Fiscal ----
  const t = e.taxes;
  const efficiency = 1 - (pol.corruption / 100) * 0.35 + md("revenueMult");
  // High rates erode the tax base (a simple Laffer effect).
  const eff = (rate: number, knee: number) => rate - Math.max(0, rate - knee) * 0.5;
  e.revenue = gdpBefore * (eff(t.income, 40) * 0.005 + eff(t.corporate, 30) * 0.002 + eff(t.consumption, 22) * 0.005) * efficiency
    + e.imports * (t.tariff / 100) * efficiency + royalties;
  const spendPct = Object.values(e.budget).reduce((a, v) => a + v, 0) + md("spendPct") + e.subsidy.pct + (e.exportPromo ? 0.3 : 0);
  const bondRate = clamp(e.rate * 0.6 + 1.5 + Math.max(0, debtRatio - 0.6) * 5 + Math.max(0, 50 - pol.stability) * 0.08, 0.5, 30);
  const maintenance = g.buildings.reduce((a, b) => a + (BUILDINGS.find(d => d.id === b.type)!.cost * b.level), 0) * scale * 0.02;
  const running = gdpBefore * spendPct / 100 + e.debt * bondRate / 100 + maintenance;
  e.expenditure = running + construction * 12;
  const balance = e.revenue - e.expenditure;
  e.treasury += balance / 12;
  if (e.treasury < 0) { e.debt -= e.treasury; e.treasury = 0; }
  e.debt = Math.max(0, e.debt * (1 - Math.max(0, e.inflation) / 2400)); // inflation erodes real debt

  // ---- Demand cycle, inflation, unemployment ----
  const deficit = -balance / gdpBefore;
  const vulnerable = dependence > 0.08 ? rng.range(-0.012, 0.011) * dependence * 4 : 0;
  e.gap = clamp(e.gap * 0.93 + (deficit - 0.02) * 0.02 - (e.rate - e.inflation - 2) * 0.0004 + md("demand") / 12
    + tradeRatio * 0.008 + vulnerable + rng.range(-0.0025, 0.0025), -0.12, 0.1);
  const inflTarget = 2.8 + e.gap * 55 + Math.max(0, debtRatio - 0.9) * 5 + Math.max(0, deficit - 0.05) * 40
    + (100 - e.currency) * 0.05 + energyShort * 25 + t.tariff * 0.03 - (e.rate - 5) * 0.6 + md("inflation");
  e.inflation = clamp(e.inflation + (inflTarget - e.inflation) * 0.09 + rng.range(-0.12, 0.12), -4, 80);
  const uTarget = 6 - e.gap * 70 + md("unemployment") - (e.budget.infrastructure - 3) * 0.3 - (e.growth - 0.025) * 25
    + Math.max(0, 45 - s.edu) * 0.08 + (e.importCurb ? -0.2 : 0);
  e.unemployment = clamp(e.unemployment + (uTarget - e.unemployment) * 0.07, 1.5, 40);

  // ---- Supply side: sector growth (annual rates) ----
  const adultGrowth = clamp(((g.pop.young / 15 - g.pop.adult / 48) / g.pop.adult), -0.02, 0.035);
  const realRate = e.rate - e.inflation;
  const common = 0.01 + adultGrowth * 0.6
    + (s.edu - 50) * 0.0003 + (s.health - 50) * 0.0001 + (conn - 35) * 0.0002
    + (pol.institutions - 50) * 0.00015 - (pol.corruption - 40) * 0.0002
    - Math.max(0, 50 - pol.stability) * 0.0006
    - (t.corporate - 22) * 0.0004 - (t.income - 28) * 0.0002
    - (realRate - 2) * 0.0008 - energyShort * 0.15 - waterShort * 0.08
    - Math.max(0, e.inflation - 8) * 0.0008 - Math.max(0, debtRatio - 0.9) * 0.012
    - Math.min(0.012, Math.max(0, perCap / 30000 - 1) * 0.006) // richer economies converge
    + md("growth") + partners * 0.001 - t.tariff * 0.0001;
  const avgDev = g.regions.reduce((a, r) => a + r.development * r.share, 0);
  for (const k of SECTORS) {
    let gr = common + md("growth_" + k) + (avgDev - 45) * 0.0001;
    if (e.subsidy.sector === k) gr += 0.006 * Math.min(e.subsidy.pct, 3);
    if (k === "technology") gr += (s.edu - 55) * 0.0007 + (e.budget.research - 1) * 0.006;
    if (k === "agriculture") gr -= 0.006 + Math.max(0, 55 - s.env) * 0.0007;
    if (k === "tourism") gr += (s.env - 60) * 0.0004 + (pol.stability - 60) * 0.0004 + (100 - e.currency) * 0.0003;
    if (k === "construction") gr += g.projects.length * 0.002 + (e.budget.infrastructure - 3) * 0.004;
    if (k === "mining") gr += (RES.reduce((a, x) => a + (RESOURCE_INFO[x].renew ? 0 : g.resources[x].level), 0) - 8) * 0.0006;
    for (const r of g.regions) {
      if (r.priority === "industry" && (k === "manufacturing" || k === "mining")) gr += r.share * 0.012;
      if (r.priority === "agriculture" && k === "agriculture") gr += r.share * 0.02;
      if (r.priority === "services" && (k === "services" || k === "technology")) gr += r.share * 0.01;
      if (k === "manufacturing") gr += r.share * r.zones * 0.006;
    }
    e.sectors[k] *= 1 + gr / 12;
  }
  e.growth = e.growth * 0.9 + (Math.pow(gdpOf(g) / gdpBefore, 12) - 1) * 0.1;

  // ---- Human development and environment ----
  const wealth = clamp(Math.log(perCap / 1000) * 14, -10, 55);
  const toward = (cur: number, target: number, k: number) => cur + (target - cur) * k;
  s.edu = clamp(toward(s.edu, 20 + e.budget.education * 6 + wealth * 0.5 + md("eduT"), 0.008));
  s.health = clamp(toward(s.health, 16 + e.budget.health * 6 + wealth * 0.55 + md("healthT") - waterShort * 60, 0.012));
  const industry = (e.sectors.manufacturing + e.sectors.mining + e.sectors.energy) / gdpOf(g);
  const clean = plants("solar") + plants("hydro") + plants("nuclear");
  s.env = clamp(toward(s.env, 75 - industry * 60 + e.budget.environment * 10 + md("envT") + clean - RES.filter(k => !RESOURCE_INFO[k].renew).reduce((a, k) => a + g.resources[k].level, 0) * 0.5, 0.01));
  s.life = toward(s.life, 46 + s.health * 0.38 + md("lifeExp") - Math.max(0, 50 - s.env) * 0.1, 0.01);
  s.urban = clamp(toward(s.urban, 25 + wealth * 1.1 + industry * 30, 0.003), 5, 96);

  // ---- Demography (three age cohorts, monthly flows) ----
  const birthTarget = clamp(46 - s.edu * 0.3 - s.urban * 0.12 + md("birth") - (e.unemployment - 7) * 0.2, 7, 48);
  s.birth = toward(s.birth, birthTarget, 0.01);
  const mort = clamp((90 - s.life) / 30, 0.25, 2);
  const births = popBefore * s.birth / 12000;
  const dy = g.pop.young * 0.004 * mort / 12, da = g.pop.adult * 0.005 * mort / 12, ds = g.pop.senior * (0.04 + mort * 0.018) / 12;
  const toAdult = g.pop.young / 180, toSenior = g.pop.adult / 600;
  const migration = popBefore * clamp((7 - e.unemployment) * 0.0003 + (pol.stability - 55) * 0.00006, -0.008, 0.006) / 12;
  g.pop.young += births - dy - toAdult;
  g.pop.adult += toAdult - toSenior - da + migration;
  g.pop.senior += toSenior - ds;
  s.death = (dy + da + ds) * 12000 / popBefore;
  // Private building keeps pace only partly with demand.
  s.housing += popBefore * 0.0007 * (1 + e.gap * 5) + (md("housing") - g.cooldowns["_housing"] || 0) * g.pop0;
  g.cooldowns["_housing"] = md("housing");
  const housingShort = Math.max(0, 1 - s.housing / popOf(g));

  // ---- Regions ----
  for (let i = 0; i < g.regions.length; i++) {
    const r = g.regions[i];
    const local = g.buildings.filter(b => b.region === i).reduce((a, b) => a + b.level, 0);
    const target = clamp(wealth + local * 4 + r.zones * 7 + r.serviceLevel * 6 + (i ? 0 : 10) + md("regional") + (s.edu - 50) * 0.3 + 8);
    r.development = toward(r.development, target, 0.015);
  }
  const weight = g.regions.map((r, i) => r.share * (1 + (r.development - avgDev) * 0.00015 + (i ? 0 : s.urban * 0.000004)));
  const tw = weight.reduce((a, b) => a + b, 0);
  g.regions.forEach((r, i) => (r.share = weight[i] / tw));

  // ---- Defence and security ----
  const d = g.defence, al = d.alloc;
  const alSum = al.training + al.equipment + al.logistics + al.border + al.emergency || 1;
  // Funding per head of personnel determines how far the budget stretches.
  const funding = e.budget.defence * clamp((g.pop0 * 4) / Math.max(1, d.personnel), 0.4, 1.6);
  const lvl = (share: number) => clamp(20 + funding * 14 * (share / alSum) * 5);
  d.readiness = toward(d.readiness, clamp((lvl(al.training) + lvl(al.logistics)) / 2 + md("readiness")), 0.03);
  d.equipment = toward(d.equipment, lvl(al.equipment), 0.015);
  d.border = toward(d.border, clamp(lvl(al.border) + d.personnel / popOf(g)), 0.03);
  d.preparedness = toward(d.preparedness, lvl(al.emergency), 0.03);
  const allies = g.neighbours.filter(n => n.alliance).length, hostile = g.neighbours.filter(n => n.relation < -40).length;
  d.security = clamp((d.readiness + d.equipment + d.border) / 3 + allies * 7 - hostile * 8 + md("security") + 5);

  // ---- Politics ----
  pol.corruption = clamp(toward(pol.corruption, 48 - pol.institutions * 0.3 + md("corruptionT") + (e.budget.administration < 1.5 ? 10 : 0), 0.015));
  pol.institutions = clamp(toward(pol.institutions, 25 + s.edu * 0.4 + e.budget.administration * 7 + md("institutions"), 0.008));
  pol.legitimacy = clamp(toward(pol.legitimacy, 55 + md("legitimacy") + (pol.approval - 50) * 0.4 - (pol.corruption - 40) * 0.3, 0.04));
  const approvalTarget = 54 + md("approval") - (e.unemployment - 6) * 1.6 - Math.max(0, e.inflation - 4) * 1.4 + e.growth * 120
    - (t.income - 28) * 0.45 - (t.consumption - 14) * 0.45 + (e.budget.welfare - 6) * 1.6 + (s.health - 50) * 0.12 + (s.edu - 50) * 0.08
    - housingShort * 100 - energyShort * 70 - waterShort * 60 - (pol.corruption - 40) * 0.18 + (d.security - 55) * 0.08 - Math.max(0, d.personnel / popOf(g) - 8);
  pol.approval = clamp(toward(pol.approval, approvalTarget, 0.09) + rng.range(-0.8, 0.8));
  const stabTarget = 30 + pol.approval * 0.45 + pol.legitimacy * 0.2 + md("stability") - (e.unemployment - 7) * 0.8 - Math.max(0, e.inflation - 8) - (d.security < 40 ? 8 : 0);
  pol.stability = clamp(toward(pol.stability, stabTarget, 0.07));
  pol.capital = clamp(pol.capital + 1.5 + pol.approval / 35);
  pol.stableStreak = pol.stability > 50 ? pol.stableStreak + 1 : 0;
  // Parties: ruling support follows approval, the rest share the remainder.
  const ruling = pol.parties[0];
  ruling.support = clamp(toward(ruling.support, pol.approval * 0.8, 0.08), 5, 80);
  const others = pol.parties.slice(1);
  others.forEach(p => (p.support = Math.max(3, p.support + rng.range(-0.6, 0.6))));
  const os = others.reduce((a, p) => a + p.support, 0);
  others.forEach(p => (p.support = p.support / os * (100 - ruling.support)));

  if (GOVS[g.government].election) {
    pol.nextElection--;
    if (pol.nextElection <= 0) g.pending.push({ id: "election", target: 0 });
  }

  // ---- Research ----
  if (g.research.active) {
    const tech = TECHS.find(x => x.id === g.research.active)!;
    const points = (e.budget.research * 2.6 + s.edu / 28) * (1 + md("research"));
    const p = (g.research.progress[tech.id] || 0) + points;
    g.research.progress[tech.id] = p;
    if (p >= tech.cost) { g.research.done.push(tech.id); g.research.active = null; news(g, `Research complete: ${tech.name}.`, "good"); }
  }

  // ---- Diplomacy ----
  for (const n of g.neighbours) {
    n.gdp *= 1 + rng.range(-0.002, 0.006);
    n.military = clamp(n.military + rng.range(-0.6, 0.6), 10, 100);
    const base = (n.embassy ? 15 : -5) + (n.trade ? 20 : 0) + (n.pact ? 10 : 0) + (n.alliance ? 25 : 0)
      + (n.government === g.government ? 10 : 0) + md("diplomacy") * 10;
    n.relation = clamp(n.relation + (base - n.relation) * 0.015 + rng.range(-1.6, 1.6), -100, 100);
    if (n.cooldown > 0) n.cooldown--;
    if (n.alliance && n.relation < 20) { n.alliance = false; news(g, `${n.name} leaves the alliance.`, "bad"); }
    if (n.trade && n.relation < -20) { n.trade = false; news(g, `${n.name} suspends trade.`, "bad"); }
  }

  g.timed.forEach(x => x.months--);
  g.timed = g.timed.filter(x => x.months > 0);
  if (g.month % 12 === 0) pol.candidates = candidates(rng);

  // ---- Events, history, reports, achievements, collapse ----
  rollEvents(g, rng, { dependence, energyShort, housingShort });
  if (g.month % 3 === 0) g.history.push(snapshot(g));
  if (g.month % 12 === 0) annualReport(g);
  checkAchievements(g);
  pol.badMonths = pol.stability < 12 ? pol.badMonths + 1 : 0;
  if (pol.badMonths >= 8) g.gameOver = "Prolonged instability has brought down the state.";
  g.rng = rng.state;
}

export function checkAchievements(g: Game) {
  for (const a of ACHIEVEMENTS) if (g.achievements[a.id] === undefined && a.progress(g) >= 1) {
    g.achievements[a.id] = g.month; news(g, `Achievement unlocked: ${a.name}`, "good");
  }
}

function annualReport(g: Game) {
  const now = snapshot(g);
  const prev = g.history.find(h => h.month === g.month - 12) ?? g.history[0] ?? now;
  const pct = (a: number, b: number) => `${a >= b ? "+" : ""}${((a / (b || 1) - 1) * 100).toFixed(1)}%`;
  g.reports.unshift({ year: g.params.startYear + g.month / 12 - 1, text: [
    `Real GDP ${pct(now.gdp, prev.gdp)}; population ${pct(now.pop, prev.pop)}.`,
    `Inflation ${now.inflation}% and unemployment ${now.unemployment}%.`,
    `Debt is ${(g.econ.debt / gdpOf(g) * 100).toFixed(0)}% of GDP; budget ${g.econ.revenue >= g.econ.expenditure ? "surplus" : "deficit"}.`,
    `Education ${now.education}, health ${now.health}, environment ${now.environment}.`,
    `Public approval ${now.approval}% (${(now.approval - prev.approval).toFixed(1)} points).`,
  ] });
}

/** Advance up to n months, stopping when a decision is required. */
export function advance(g: Game, n: number) {
  for (let i = 0; i < n && !g.pending.length && !g.gameOver; i++) tick(g);
}