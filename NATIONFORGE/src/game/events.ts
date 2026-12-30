import { Rng, clamp } from "./rng";
import { GOVS, TECHS, RESOURCE_INFO, gdpOf } from "./data";
import { RES, type Game, type Mods, type Res } from "./types";
import { news } from "./engine";

interface Effect {
  money?: number;      // % of GDP, negative = cost
  approval?: number; stability?: number; legitimacy?: number; corruption?: number; env?: number;
  relation?: number; output?: number; damage?: number; reserves?: number; research?: number; resolve?: boolean;
  timed?: { months: number; mods: Mods };
}
export interface Choice { label: string; hint: string; fx: Effect; }
interface Ctx { dependence: number; energyShort: number; housingShort: number; }
export interface EventDef {
  id: string; title: string; text: string; weight: (g: Game, c: Ctx) => number; choices: Choice[];
  target?: "region"|"neighbour"|"resource";
}
const ch = (label: string, hint: string, fx: Effect): Choice => ({ label, hint, fx });
const prep = (g: Game) => 1.3 - g.defence.preparedness / 100;

export const EVENTS: EventDef[] = [
  { id: "recession", title: "Economic Recession", text: "Demand is collapsing and firms are laying off workers.",
    weight: g => g.econ.gap > 0.02 || g.econ.debt > gdpOf(g) ? 2 : 0.5, choices: [
      ch("Launch stimulus", "Costs 2% GDP, softens the fall, adds debt", { money: -2, approval: 3, timed: { months: 18, mods: { demand: -0.005 } } }),
      ch("Ride it out", "Saves money, deeper slump", { approval: -5, timed: { months: 18, mods: { demand: -0.045 } } }),
      ch("Austerity", "Cuts debt, deepens pain", { money: 1, approval: -9, stability: -4, timed: { months: 18, mods: { demand: -0.065 } } }),
    ] },
  { id: "breakthrough", title: "Technological Breakthrough", text: "Your scientists report a major advance.",
    weight: g => g.social.edu > 55 ? 0.8 : 0.2, choices: [
      ch("Commercialise it", "Costs 0.5% GDP; tech boom for 5 years", { money: -0.5, timed: { months: 60, mods: { growth_technology: 0.025 } } }),
      ch("Share with universities", "Large research boost", { research: 120, approval: 1 }),
    ] },
  { id: "drought", title: "Severe Drought", text: "Reservoirs are falling and harvests are failing.", target: "region",
    weight: g => g.social.env < 50 ? 1.6 : 0.6, choices: [
      ch("Emergency relief", "Costs 1% GDP", { money: -1, approval: 3, timed: { months: 8, mods: { growth_agriculture: -0.06 } } }),
      ch("Ration water", "Cheap but unpopular", { approval: -6, timed: { months: 8, mods: { growth_agriculture: -0.1 } } }),
      ch("Build resilience", "Costs 2% GDP; lasting water gains", { money: -2, timed: { months: 240, mods: { water: 8 } } }),
    ] },
  { id: "flood", title: "Major Flooding", text: "Rivers have burst their banks around {t}.", target: "region",
    weight: g => g.regions.some(r => r.river) ? 0.6 : 0.1, choices: [
      ch("Full reconstruction", "Costs 1.5% GDP", { money: -1.5, approval: 3 }),
      ch("Minimal response", "Infrastructure lost", { approval: -7, damage: 2, output: -1 }),
    ] },
  { id: "quake", title: "Earthquake", text: "A powerful earthquake has struck {t}.", target: "region",
    weight: () => 0.3, choices: [
      ch("Mobilise everything", "Costs 2% GDP, scaled by preparedness", { money: -2, approval: 4, output: -0.5 }),
      ch("Rely on local authorities", "Damage and anger", { approval: -10, stability: -5, damage: 3, output: -2 }),
    ] },
  { id: "discovery", title: "Mineral Discovery", text: "Surveyors have found new deposits of {t}.", target: "resource",
    weight: () => 0.7, choices: [
      ch("Develop rapidly", "Big reserves, environmental cost", { reserves: 1.5, env: -5 }),
      ch("Develop responsibly", "Smaller reserves, costs 0.3% GDP", { money: -0.3, reserves: 1 }),
    ] },
  { id: "babyboom", title: "Population Boom", text: "Birth rates are surging.",
    weight: g => g.social.birth > 18 && g.econ.growth > 0.02 ? 1 : 0.2, choices: [
      ch("Expand family services", "Costs 1% GDP", { money: -1, approval: 5, timed: { months: 60, mods: { birth: 3, healthT: 3 } } }),
      ch("No action", "Services are strained", { approval: -3, timed: { months: 60, mods: { birth: 3, eduT: -5 } } }),
    ] },
  { id: "infrafail", title: "Infrastructure Failure", text: "A bridge and grid collapse has paralysed {t}.", target: "region",
    weight: g => g.econ.budget.infrastructure < 2.5 ? 2.5 : 0.2, choices: [
      ch("Repair and audit", "Costs 1% GDP", { money: -1, approval: 1 }),
      ch("Patch it", "Lasting connectivity loss", { approval: -5, damage: 1, timed: { months: 36, mods: { connectivity: -8 } } }),
    ] },
  { id: "tradeopp", title: "Trade Opportunity", text: "{t} proposes a preferential market deal.", target: "neighbour",
    weight: g => g.neighbours.some(n => n.embassy) ? 1.2 : 0.3, choices: [
      ch("Accept", "Exports up; some industries suffer", { relation: 15, timed: { months: 60, mods: { trade: 0.03, growth_manufacturing: -0.004 } } }),
      ch("Decline politely", "No change", { relation: -3 }),
    ] },
  { id: "crisis", title: "Diplomatic Crisis", text: "A border and water-rights dispute with {t} is escalating.", target: "neighbour",
    weight: g => g.neighbours.some(n => n.relation < 0) ? 1.8 : 0.15, choices: [
      ch("Request international mediation", "Small cost, peaceful settlement", { money: -0.2, relation: 18, legitimacy: 5, resolve: true }),
      ch("Offer a compromise", "Relations recover; some voters object", { relation: 30, approval: -5, resolve: true }),
      ch("Stand firm", "Popular at home, damages relations", { relation: -30, approval: 5, stability: -3 }),
    ] },
  { id: "energy", title: "Energy Shortage", text: "Blackouts are spreading as demand outstrips supply.",
    weight: (_g, c) => c.energyShort > 0.02 ? 5 : 0, choices: [
      ch("Import power", "Costs 1% GDP, temporary supply", { money: -1, timed: { months: 24, mods: { energy: 15 } } }),
      ch("Rolling blackouts", "Output and approval suffer", { approval: -8, output: -1.5 }),
    ] },
  { id: "tourboom", title: "Tourism Boom", text: "Your landscapes have become a global sensation.",
    weight: g => g.social.env > 60 && g.politics.stability > 55 ? 0.9 : 0, choices: [
      ch("Build for visitors", "Costs 0.5% GDP", { money: -0.5, timed: { months: 48, mods: { growth_tourism: 0.05 } } }),
      ch("Limit numbers", "Protects nature", { env: 4, timed: { months: 48, mods: { growth_tourism: 0.02 } } }),
    ] },
  { id: "science", title: "Scientific Discovery", text: "A university team has published a landmark finding.",
    weight: g => g.social.edu > 45 ? 0.6 : 0.1, choices: [
      ch("Fund follow-up", "Costs 0.4% GDP", { money: -0.4, research: 150 }),
      ch("Celebrate it", "National pride", { approval: 3, research: 30 }),
    ] },
  { id: "protest", title: "Mass Protests", text: "Crowds fill the streets of the capital demanding change.",
    weight: g => g.politics.approval < 38 || g.politics.stability < 40 ? 4 : 0, choices: [
      ch("Negotiate and reform", "Costs 1% GDP", { money: -1, approval: 7, stability: 7, resolve: true }),
      ch("Wait them out", "Disruption continues", { stability: -7, output: -0.8 }),
      ch("Ban gatherings", "Order returns, legitimacy falls", { stability: 4, legitimacy: -15, approval: -8 }),
    ] },
  { id: "scandal", title: "Corruption Scandal", text: "A minister is accused of taking bribes.",
    weight: g => g.politics.corruption > 45 ? 1.5 : 0.2, choices: [
      ch("Independent inquiry", "Short-term pain, cleaner state", { approval: -3, corruption: -10, legitimacy: 5 }),
      ch("Bury the story", "Corruption grows", { corruption: 8, legitimacy: -6 }),
    ] },
  { id: "commodity", title: "Commodity Price Crash", text: "Your main export has lost much of its value.",
    weight: (_g, c) => c.dependence > 0.07 ? 2.5 : 0, choices: [
      ch("Diversification programme", "Costs 1.5% GDP", { money: -1.5, timed: { months: 36, mods: { demand: -0.02, growth_services: 0.012, growth_technology: 0.012 } } }),
      ch("Absorb the shock", "Deep slowdown", { approval: -5, timed: { months: 24, mods: { demand: -0.06 } } }),
    ] },
  { id: "housing", title: "Housing Crisis", text: "Rents have soared and families cannot find homes.",
    weight: (_g, c) => c.housingShort > 0.03 ? 3 : 0, choices: [
      ch("Emergency housing fund", "Costs 1.5% GDP", { money: -1.5, approval: 5, timed: { months: 36, mods: { housing: 0.04 } } }),
      ch("Leave it to the market", "Anger grows", { approval: -7, stability: -3 }),
    ] },
  { id: "epidemic", title: "Disease Outbreak", text: "A contagious illness is spreading quickly.",
    weight: g => g.social.health < 50 ? 1 : 0.25, choices: [
      ch("National health response", "Costs 1% GDP", { money: -1, approval: 2, output: -0.5 }),
      ch("Keep the economy open", "Lives and trust lost", { approval: -8, output: -1.5, timed: { months: 18, mods: { healthT: -10, lifeExp: -3 } } }),
    ] },
];

export function rollEvents(g: Game, rng: Rng, ctx: Ctx) {
  if (g.pending.length || !rng.chance(0.17)) return;
  const pool = EVENTS.map(e => ({ e, w: (g.cooldowns[e.id] ?? 0) > g.month ? 0 : e.weight(g, ctx) })).filter(x => x.w > 0);
  let roll = rng.next() * pool.reduce((a, x) => a + x.w, 0);
  const found = pool.find(x => (roll -= x.w) <= 0);
  if (!found) return;
  const e = found.e;
  let target = 0;
  if (e.target === "region") target = rng.int(0, g.regions.length - 1);
  if (e.target === "resource") target = rng.int(0, 6);
  if (e.target === "neighbour") {
    if (!g.neighbours.length) return;
    const sorted = g.neighbours.map((n, i) => [n.relation, i]).sort((a, b) => a[0] - b[0]);
    target = e.id === "crisis" ? sorted[0][1] : sorted[sorted.length - 1][1];
  }
  g.cooldowns[e.id] = g.month + 30;
  g.pending.push({ id: e.id, target });
}

export function describe(g: Game, id: string, target: number): { title: string; text: string; choices: Choice[] } {
  if (id === "election") {
    const vote = voteShare(g);
    return { title: "National Election",
      text: `The country goes to the polls. Your projected vote is about ${vote.toFixed(0)}% (45% needed to govern outright).`,
      choices: [ch("Hold a clean election", "Legitimacy rises", { legitimacy: 6 }),
        ...(GOVS[g.government].election ? [ch("Offer pre-election giveaways", "Costs 1% GDP, +5% vote", { money: -1 })] : [])] };
  }
  const e = EVENTS.find(x => x.id === id)!;
  const name = e.target === "region" ? g.regions[target].name : e.target === "neighbour" ? g.neighbours[target].name
    : e.target === "resource" ? RESOURCE_INFO[RES[target] as Res].label : "";
  return { title: e.title, text: e.text.replace("{t}", name), choices: e.choices };
}

export const voteShare = (g: Game) => clamp(g.politics.approval * 0.65 + g.politics.parties[0].support * 0.35 + g.politics.campaign);

export function resolve(g: Game, index: number) {
  const p = g.pending[0]; if (!p) return;
  const d = describe(g, p.id, p.target), choice = d.choices[index], fx = choice.fx;
  const def = EVENTS.find(x => x.id === p.id);
  const gdp = gdpOf(g), pol = g.politics;
  if (fx.money) {
    const disaster = p.id === "quake" || p.id === "flood";
    g.econ.treasury += gdp * fx.money / 100 * (disaster ? prep(g) : 1);
    if (g.econ.treasury < 0) { g.econ.debt -= g.econ.treasury; g.econ.treasury = 0; }
  }
  pol.approval = clamp(pol.approval + (fx.approval || 0));
  pol.stability = clamp(pol.stability + (fx.stability || 0));
  pol.legitimacy = clamp(pol.legitimacy + (fx.legitimacy || 0));
  pol.corruption = clamp(pol.corruption + (fx.corruption || 0));
  g.social.env = clamp(g.social.env + (fx.env || 0));
  if (fx.relation && def?.target === "neighbour") {
    const n = g.neighbours[p.target]; n.relation = clamp(n.relation + fx.relation, -100, 100);
  }
  if (fx.output) for (const k in g.econ.sectors) g.econ.sectors[k as keyof typeof g.econ.sectors] *= 1 + fx.output * prep(g) / 100;
  if (fx.damage) {
    let left = Math.max(1, Math.round(fx.damage * prep(g)));
    for (const b of g.buildings.filter(x => x.region === p.target)) while (left > 0 && b.level > 0) { b.level--; left--; }
    g.buildings = g.buildings.filter(b => b.level > 0);
    g.regions[p.target].development = clamp(g.regions[p.target].development - 8 * prep(g));
  }
  if (fx.reserves) {
    const k = RES[p.target], r = g.resources[k];
    r.reserves += RESOURCE_INFO[k].cap * 25 * (g.gdp0 / 30000) * fx.reserves;
    r.level = Math.max(r.level, 1);
  }
  if (fx.research) {
    const id = g.research.active ?? TECHS.find(t => !g.research.done.includes(t.id) && t.pre.every(x => g.research.done.includes(x)))?.id;
    if (id) { g.research.progress[id] = (g.research.progress[id] || 0) + fx.research; g.research.active = id; }
  }
  if (fx.resolve) g.counters.crisesResolved++;
  if (fx.timed) g.timed.push({ label: d.title, months: fx.timed.months, mods: { ...fx.timed.mods } });
  news(g, `${d.title}: ${choice.label}.`);

  if (p.id === "election") {
    const rng = new Rng(g.rng);
    const vote = voteShare(g) + (index === 1 ? 5 : 0) + rng.range(-4, 4);
    g.rng = rng.state;
    pol.nextElection = GOVS[g.government].election; pol.campaign = 0;
    if (vote >= 45) { g.counters.elections++; pol.capital = 100; news(g, `Election won with ${vote.toFixed(1)}%.`, "good"); }
    else if (vote >= 37) { g.counters.elections++; pol.capital = 20; pol.stability -= 5; news(g, `${vote.toFixed(1)}%: you survive in a coalition.`, "info"); }
    else g.gameOver = `You lost the election with ${vote.toFixed(1)}% of the vote.`;
  }
  g.pending.shift();
}