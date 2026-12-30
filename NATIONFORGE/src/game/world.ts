import { Rng, hashSeed, clamp } from "./rng";
import { getMap, BIOMES, N } from "./mapgen";
import { GOVS, RESOURCE_INFO } from "./data";
import { RES, type Game, type GenParams, type GovId, type Minister, type Region, type Res, type ResState } from "./types";

const A = ["Al","Bel","Cor","Dra","El","Fen","Gal","Hal","Is","Kar","Lor","Mar","Nor","Or","Per","Quel","Ros","Sel","Tor","Ul","Val","Wes","Yar","Zan"];
const B = ["a","e","i","o","an","en","ar","ir","or",""];
const C = ["dia","land","mar","nia","via","ria","stan","gard","vale","mere","thia","ska","dor","heim"];
const place = (r: Rng) => r.pick(A) + r.pick(B) + r.pick(C);
const person = (r: Rng) => `${r.pick(A)}${r.pick(["a","en","ia","ok","us","el"])} ${r.pick(A)}${r.pick(["son","ov","ez","ard","ini","well"])}`;
export const ANIMALS = ["Golden Eagle","Snow Leopard","Red Stag","Grey Wolf","Brown Bear","White Heron","Ibex","Orca","Falcon","Lynx","Bison","Crane"];
export const PALETTE = ["#b91c1c","#1d4ed8","#15803d","#facc15","#f8fafc","#111827","#7c3aed","#0891b2","#ea580c","#7f1d1d"];
export const LAYOUTS = ["horizontal","vertical","bicolor","cross","nordic","diagonal","canton","border","chevron"];
export const EMBLEMS = ["none","star","stars","circle","sun","crescent","triangle","diamond","ring"];

export const defaultParams = (seed: string): GenParams => ({
  seed, name: "", size: "medium", population: "modest", climate: "random", terrain: "balanced", location: "random",
  abundance: 1, development: "emerging", government: "random", mountains: 1, seaLevel: 0.47, rivers: 9, neighbours: 4, regions: 7, startYear: 0,
});
export const randomSeed = () => Math.random().toString(36).slice(2, 10).toUpperCase();

export function candidates(r: Rng): Minister[] {
  return Array.from({ length: 6 }, () => ({ name: person(r), skill: r.int(30, 95), integrity: r.int(20, 95) }));
}

export function createGame(p: GenParams): Game {
  const map = getMap(p);
  const r = new Rng(hashSeed(p.seed + "|world"));
  const name = p.name.trim() || place(r);
  const government: GovId = p.government === "random" ? r.pick(Object.keys(GOVS) as GovId[]) : p.government;
  const popM = r.range(...({ tiny: [0.8, 3], modest: [5, 18], large: [25, 60], vast: [90, 200] } as const)[p.population]);
  const perCap = { developing: 3500, emerging: 11000, developed: 30000 }[p.development] * r.range(0.85, 1.15);
  const dev = { developing: 0, emerging: 1, developed: 2 }[p.development];
  const gdp = popM * perCap;
  const scale = gdp / 30000;

  // Regions from map cells
  const counts = Array.from({ length: p.regions }, () => ({ cells: 0, hab: 0, biome: new Array(12).fill(0), coast: false, river: false, res: new Set<Res>() }));
  let own = 0;
  for (let i = 0; i < N; i++) {
    const k = map.region[i]; if (k < 0) continue;
    const c = counts[k]; own++; c.cells++; c.biome[map.biome[i]]++;
    c.hab += [0, 0, 1, .7, .4, .15, .5, .15, .02, .15, 1.3, .5][map.biome[i]] + (map.river[i] ? 1 : 0) + (map.coast[i] ? .8 : 0);
    if (map.coast[i]) c.coast = true;
    if (map.river[i]) c.river = true;
  }
  const rich: Record<string, number> = {};
  for (const d of map.deposits) {
    const k = map.region[d.cell];
    if (k >= 0) { counts[k].res.add(d.type); rich[d.type] = (rich[d.type] || 0) + d.size; }
  }
  const totalHab = counts.reduce((a, c, i) => a + c.hab * (i ? 1 : 2), 0) || 1;
  const regions: Region[] = counts.map((c, i) => ({
    name: i === 0 ? `${name} Capital District` : `${place(r)} ${r.pick(["Province","March","Shire","Territory","County"])}`,
    city: place(r), share: (c.hab * (i ? 1 : 2)) / totalHab,
    terrain: BIOMES[c.biome.indexOf(Math.max(...c.biome))], resources: [...c.res],
    development: clamp(20 + dev * 22 + (i ? r.range(-8, 8) : 12)), priority: "none", zones: 0, serviceLevel: 0, coastal: c.coast, river: c.river,
  }));

  const resources = {} as Record<Res, ResState>;
  for (const k of RES) {
    const d = Math.min(rich[k] || 0, 25), info = RESOURCE_INFO[k];
    const level = d ? Math.min(6, Math.ceil(d / 5) + (dev > 0 ? 1 : 0)) : 0;
    resources[k] = { reserves: info.renew ? d * info.cap : d * 130 * scale, level, production: 0, consumption: info.cons * scale,
      stock: info.cons * scale * 0.5, price: info.price, export: true, value: 0 };
  }

  const shares = { agriculture: [.28,.12,.04], manufacturing: [.17,.23,.19], technology: [.02,.06,.13], energy: [.06,.07,.06],
    tourism: [.04,.05,.06], mining: [.08,.06,.03], construction: [.07,.08,.07], services: [.28,.33,.42] };
  const sectors = Object.fromEntries(Object.entries(shares).map(([k, v]) => [k, v[dev] * gdp])) as Game["econ"]["sectors"];

  const flag = { layout: r.pick(LAYOUTS), colors: [...PALETTE].map(c => [r.next(), c] as const).sort((a, b) => a[0] - b[0]).slice(0, 3).map(x => x[1]), emblem: r.pick(EMBLEMS) };
  const partyNames = ["National Union","Progress Party","Labour Alliance","Green Commonwealth","Liberty League","Heritage Front"];
  const start = r.int(1950, 2025);
  const startYear = p.startYear || start;
  const election = GOVS[government].election;
  const colors = ["#8a5a5a","#6d5a8a","#8a7a4a","#4a7a8a","#8a5a7a","#5a6a8a"];

  const g: Game = {
    version: 1, id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, saveName: name, updated: Date.now(),
    params: { ...p, startYear }, government, month: 0, rng: hashSeed(p.seed + "|sim"), gdp0: gdp, pop0: popM,
    identity: {
      name, leader: person(r), flag, location: map.location,
      area: Math.round(own * { small: 45, medium: 110, large: 300, huge: 700 }[p.size]),
      motto: `${r.pick(["Unity","Strength","Liberty","Wisdom","Honour","Hope"])}, ${r.pick(["Labour","Justice","Peace","Courage","Progress"])} and ${r.pick(["Prosperity","Dignity","Renewal","Truth"])}`,
      language: name.replace(/[aeiou]?$/, "") + r.pick(["ian","ese","ic","ish"]),
      currency: `${name.slice(0, 4)} ${r.pick(["Crown","Mark","Dollar","Florin","Taler","Real"])}`,
      symbol: r.pick(["₵","₣","₭","₮","₲","¤"]),
      animal: r.pick(ANIMALS), anthem: `${r.pick(["Rise,","Forever","Hail","Song of","Dawn over"])} ${name}`,
    },
    regions,
    pop: { young: popM * [.4,.29,.18][dev], adult: popM * [.56,.64,.66][dev], senior: popM * [.04,.07,.16][dev] },
    social: { birth: [36,23,13][dev], death: [13,8,9][dev], life: [56,68,77][dev], urban: [28,50,74][dev],
      edu: [32,52,72][dev], health: [34,54,74][dev], env: 65, housing: popM },
    econ: {
      sectors, gap: 0, inflation: 3, unemployment: [9,7,5.5][dev], currency: 100, rate: 5,
      taxes: { income: 28, corporate: 22, consumption: 14, tariff: 8 },
      budget: { education: 4, health: 5, infrastructure: 3, defence: 2, research: 1, welfare: 6, environment: 0.5, administration: 2 },
      subsidy: { sector: "manufacturing", pct: 0 }, treasury: gdp * 0.06, debt: gdp * r.range(.2, .55),
      revenue: gdp * .23, expenditure: gdp * .25, exports: gdp * .2, imports: gdp * .2, growth: .03,
      energy: 112, water: 112, importCurb: false, exportPromo: false,
    },
    resources,
    politics: {
      approval: r.int(48, 62), stability: r.int(55, 72), legitimacy: 60, institutions: [35,50,68][dev], corruption: [55,42,25][dev], capital: 50,
      parties: [...partyNames].map(n => [r.next(), n] as const).sort((a, b) => a[0] - b[0]).slice(0, 4).map(([, n], i) =>
        ({ name: n, ideology: ["Centrist","Reformist","Conservative","Radical"][i], support: [40,27,21,12][i] })),
      cabinet: { finance: null, interior: null, foreign: null, defence: null, education: null, health: null },
      candidates: candidates(r), measures: [], nextElection: election, campaign: 0, badMonths: 0, stableStreak: 0,
    },
    research: { done: [], active: null, progress: {} },
    buildings: [], projects: [], nextId: 1,
    neighbours: Array.from({ length: p.neighbours }, (_, i) => ({
      name: place(r), government: r.pick(Object.keys(GOVS) as GovId[]), gdp: gdp * r.range(.3, 2.2), military: r.int(20, 90),
      resources: [r.pick(RES), r.pick(RES)], relation: r.int(-20, 40), embassy: false, trade: false, pact: false, alliance: false,
      cooldown: 0, color: colors[i % colors.length],
    })),
    orgs: [],
    defence: { personnel: popM * 4, readiness: 50, equipment: 45, border: 50, preparedness: 40, security: 55,
      alloc: { training: 25, equipment: 25, logistics: 20, border: 15, emergency: 15 } },
    pending: [], cooldowns: {}, timed: [],
    news: [{ month: 0, text: `You take office as leader of ${name}.`, tone: "info" }],
    history: [], reports: [], achievements: {}, counters: { elections: 0, treaties: 0, crisesResolved: 0 }, gameOver: null,
  };
  return g;
}