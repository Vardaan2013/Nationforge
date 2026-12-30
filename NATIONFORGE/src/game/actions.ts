import { BUILDINGS, GOVS, MEASURES, ORGS, RESOURCE_INFO, TECHS, gdpOf } from "./data";
import { getMap } from "./mapgen";
import { news, checkAchievements } from "./engine";
import { clamp } from "./rng";
import type { Game, Res, Neighbour } from "./types";

/** Actions mutate a draft and return a message for the player. */
const spend = (g: Game, amount: number) => {
  if (g.econ.treasury < amount) return false;
  g.econ.treasury -= amount; return true;
};
const NOFUNDS = "Not enough cash in the treasury. Issue bonds on the Economy screen.";

export function quote(g: Game, type: string) {
  const d = BUILDINGS.find(b => b.id === type)!, scale = gdpOf(g) / 30000, s0 = g.gdp0 / 30000;
  const iron = d.iron * s0, timber = d.timber * s0;
  const shortfall = Math.max(0, iron - g.resources.iron.stock) * g.resources.iron.price * 1.5
    + Math.max(0, timber - g.resources.timber.stock) * g.resources.timber.price * 1.5;
  const total = d.cost * scale + shortfall;
  return { def: d, iron, timber, shortfall, total, upfront: total * 0.25 };
}

export function siteProblem(g: Game, type: string, cell: number): string | null {
  const map = getMap(g.params), region = map.region[cell];
  const d = BUILDINGS.find(b => b.id === type)!;
  if (region < 0) return "Choose a land site inside your country.";
  if (map.biome[cell] === 1) return "Cannot build on a lake.";
  if (map.biome[cell] === 8 && type !== "solar") return "Terrain is too extreme.";
  const near = (arr: Uint8Array) => { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (arr[cell + dy * 160 + dx]) return true; return false; };
  if (d.needs === "coast" && !near(map.coast)) return "A seaport needs a coastal site.";
  if (d.needs === "river" && !near(map.river)) return "A dam needs a river site.";
  if (d.needs === "fuel" && !g.resources.coal.level && !g.resources.gas.level && g.gdp0 <= 0) return "No fuel supply.";
  if (d.needs === "nuclear" && !g.research.done.includes("nu")) return "Research Nuclear Engineering first.";
  const level = (g.buildings.find(b => b.type === type && b.region === region)?.level ?? 0)
    + g.projects.filter(p => p.type === type && p.region === region).length;
  if (level >= 5) return "Maximum level reached in this region.";
  return null;
}

export function build(g: Game, type: string, cell: number): string {
  const problem = siteProblem(g, type, cell); if (problem) return problem;
  const q = quote(g, type);
  if (!spend(g, q.upfront)) return NOFUNDS;
  g.resources.iron.stock = Math.max(0, g.resources.iron.stock - q.iron);
  g.resources.timber.stock = Math.max(0, g.resources.timber.stock - q.timber);
  const region = getMap(g.params).region[cell];
  g.projects.push({ id: g.nextId++, type, region, cell, left: q.def.months, total: q.def.months, monthly: (q.total - q.upfront) / q.def.months });
  return `${q.def.name} construction started in ${g.regions[region].name}.`;
}
export function cancelProject(g: Game, id: number) {
  g.projects = g.projects.filter(p => p.id !== id); return "Project cancelled. Money already spent is lost.";
}

export function toggleMeasure(g: Game, id: string) {
  const m = MEASURES.find(x => x.id === id)!, on = g.politics.measures.includes(id);
  const cost = Math.round(m.cost * GOVS[g.government].change * (on ? 0.6 : 1));
  if (g.politics.capital < cost) return `Requires ${cost} political capital.`;
  g.politics.capital -= cost;
  g.politics.measures = on ? g.politics.measures.filter(x => x !== id) : [...g.politics.measures, id];
  news(g, `${on ? "Repealed" : "Enacted"}: ${m.name}.`);
  return `${m.name} ${on ? "repealed" : "enacted"}.`;
}
export function appoint(g: Game, post: string, index: number) {
  const c = g.politics.candidates[index];
  if (!c) return "Candidate unavailable.";
  if (g.politics.capital < 6) return "Requires 6 political capital.";
  g.politics.capital -= 6; g.politics.cabinet[post] = c; g.politics.candidates.splice(index, 1);
  return `${c.name} appointed.`;
}
export function campaign(g: Game) {
  if (g.politics.campaign >= 9) return "Campaign is at full strength.";
  if (!spend(g, gdpOf(g) * 0.002)) return NOFUNDS;
  g.politics.campaign += 3; return "Campaign rallies add 3 points to your next vote.";
}

export function borrow(g: Game) {
  const amt = gdpOf(g) * 0.05;
  if ((g.econ.debt + amt) / gdpOf(g) > 2) return "Markets refuse to lend: debt is too high.";
  g.econ.debt += amt; g.econ.treasury += amt; return "Bonds issued (5% of GDP).";
}
export function repay(g: Game) {
  const amt = Math.min(g.econ.debt, g.econ.treasury, gdpOf(g) * 0.05);
  if (amt <= 0) return "No cash or no debt to repay.";
  g.econ.debt -= amt; g.econ.treasury -= amt; checkAchievements(g); return "Debt repaid.";
}

export function setExtraction(g: Game, k: Res, delta: number) {
  const r = g.resources[k], info = RESOURCE_INFO[k];
  if (delta > 0) {
    if (r.reserves <= 0) return "No reserves to exploit.";
    if (r.level >= 10) return "Already at maximum capacity.";
    if (!spend(g, info.cap * info.price * (g.gdp0 / 30000) * 0.8)) return NOFUNDS;
  }
  r.level = clamp(r.level + delta, 0, 10);
  return `${info.label} capacity now level ${r.level}.`;
}
export function sellStock(g: Game, k: Res) {
  const r = g.resources[k];
  if (r.stock < 1) return "Nothing to sell.";
  const amount = r.stock / 2; r.stock -= amount; g.econ.treasury += amount * r.price;
  return "Half the stockpile sold.";
}

export function investRegion(g: Game, i: number, what: "zones"|"serviceLevel") {
  const r = g.regions[i];
  if (r[what] >= 3) return "Maximum level reached.";
  if (!spend(g, gdpOf(g) * (what === "zones" ? 0.012 : 0.008))) return NOFUNDS;
  r[what]++;
  if (what === "zones") g.social.env = clamp(g.social.env - 2);
  return what === "zones" ? "Industrial zone developed." : "Regional services improved.";
}

export function diplomacy(g: Game, i: number, action: string): string {
  const n: Neighbour = g.neighbours[i];
  const sign = (flag: "trade"|"pact"|"alliance", need: number, label: string) => {
    if (!n.embassy) return "Open an embassy first.";
    if (n[flag]) return "Already signed.";
    if (n.relation < need) return `${n.name} requires relations of ${need}.`;
    if (g.politics.capital < 10) return "Requires 10 political capital.";
    g.politics.capital -= 10; n[flag] = true; n.relation = clamp(n.relation + 8, -100, 100); g.counters.treaties++;
    news(g, `${label} signed with ${n.name}.`, "good"); checkAchievements(g); return `${label} signed.`;
  };
  switch (action) {
    case "embassy":
      if (n.embassy) return "Embassy already open.";
      if (n.relation < -40) return "They refuse to receive your ambassador.";
      if (!spend(g, gdpOf(g) * 0.001)) return NOFUNDS;
      n.embassy = true; n.relation += 8; return "Embassy established.";
    case "envoy":
      if (n.cooldown) return `Envoys need ${n.cooldown} more months.`;
      if (!spend(g, gdpOf(g) * 0.0008)) return NOFUNDS;
      n.cooldown = 4; n.relation = clamp(n.relation + (n.embassy ? 10 : 6), -100, 100); return "Goodwill mission improves relations.";
    case "trade": return sign("trade", 10, "Trade agreement");
    case "pact": return sign("pact", 25, "Non-aggression treaty");
    case "alliance": return sign("alliance", 60, "Alliance");
    case "denounce":
      n.relation = clamp(n.relation - 25, -100, 100); n.alliance = false; g.politics.approval = clamp(g.politics.approval + (n.relation < -30 ? 1 : -1));
      return `You publicly criticise ${n.name}.`;
    case "swap": {
      if (!n.trade) return "A trade agreement is required.";
      const want = n.resources[0], r = g.resources[want];
      const give = (Object.keys(g.resources) as Res[]).filter(k => k !== want).sort((a, b) => g.resources[b].stock * g.resources[b].price - g.resources[a].stock * g.resources[a].price)[0];
      const value = g.resources[give].stock * g.resources[give].price * 0.5;
      if (value < 1) return "You have no surplus stockpile to exchange. Set a resource to 'Stockpile'.";
      g.resources[give].stock *= 0.5; r.stock += value * 1.1 / r.price; n.relation = clamp(n.relation + 4, -100, 100);
      return `Exchanged ${RESOURCE_INFO[give].label} for ${RESOURCE_INFO[want].label}.`;
    }
  }
  return "Unknown action.";
}
export function joinOrg(g: Game, id: string) {
  const o = ORGS.find(x => x.id === id)!;
  if (g.orgs.includes(id)) { g.orgs = g.orgs.filter(x => x !== id); g.politics.legitimacy -= 4; return `Left the ${o.name}.`; }
  if (g.neighbours.filter(n => n.embassy).length < o.need) return `Requires ${o.need} embassies.`;
  g.orgs.push(id); g.counters.treaties++; checkAchievements(g); return `Joined the ${o.name}.`;
}
export function startResearch(g: Game, id: string) {
  const t = TECHS.find(x => x.id === id)!;
  if (!t.pre.every(p => g.research.done.includes(p))) return "Prerequisites not met.";
  g.research.active = id; return `Researching ${t.name}.`;
}