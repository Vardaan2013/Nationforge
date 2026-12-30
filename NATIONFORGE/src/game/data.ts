import type { GovId, Mods, Res, Game } from "./types";

export const GOVS: Record<GovId, { label: string; desc: string; election: number; mods: Mods; change: number }> = {
  democracy: { label: "Democracy", desc: "Strong legitimacy; elections every 4 years; reforms cost more.", election: 48, change: 1.15, mods: { legitimacy: 12, corruptionT: -5, approval: 3 } },
  constMonarchy: { label: "Constitutional Monarchy", desc: "Very stable; elections every 5 years.", election: 60, change: 1, mods: { stability: 9, legitimacy: 8 } },
  absMonarchy: { label: "Absolute Monarchy", desc: "Cheap decrees; no elections; weaker institutions.", election: 0, change: 0.6, mods: { stability: 3, legitimacy: -12, institutions: -12, corruptionT: 8 } },
  presidential: { label: "Presidential Republic", desc: "Decisive executive; elections every 4 years.", election: 48, change: 0.9, mods: { growth: 0.002, stability: -2 } },
  parliamentary: { label: "Parliamentary Republic", desc: "Good institutions; elections every 4 years.", election: 48, change: 1.05, mods: { institutions: 10, corruptionT: -4 } },
  oneParty: { label: "One-Party State", desc: "Fast investment, low legitimacy, corruption risk.", election: 0, change: 0.55, mods: { growth_manufacturing: 0.008, growth_construction: 0.008, legitimacy: -18, corruptionT: 12, approval: -4 } },
  federal: { label: "Federal Republic", desc: "Regions develop faster; slightly costlier administration.", election: 48, change: 1.1, mods: { regional: 8, legitimacy: 6, spendPct: 0.5 } },
};

export interface Measure { id: string; name: string; kind: "policy"|"law"; cost: number; desc: string; mods: Mods; }
const m = (id: string, kind: "policy"|"law", name: string, cost: number, desc: string, mods: Mods): Measure => ({ id, kind, name, cost, desc, mods });
/** cost = political capital needed to enact. mods.spendPct = yearly cost as % of GDP. */
export const MEASURES: Measure[] = [
  m("eduPlus","policy","Increase education spending",15,"Better schools raise human capital slowly.",{ spendPct: 1, eduT: 9, approval: 2 }),
  m("infraSub","policy","Infrastructure subsidies",15,"Crowds in private building.",{ spendPct: 0.8, connectivity: 7, growth_construction: 0.012 }),
  m("corpCut","policy","Investment tax relief",18,"Higher growth, less revenue.",{ revenueMult: -0.03, growth: 0.004, approval: -1 }),
  m("health","policy","Expand healthcare",18,"Longer lives, higher cost.",{ spendPct: 1.2, healthT: 11, approval: 4 }),
  m("green","policy","Environmental protection",15,"Cleaner land; heavy industry slows.",{ spendPct: 0.3, envT: 18, growth_mining: -0.012, growth_manufacturing: -0.004, growth_tourism: 0.01 }),
  m("rnd","policy","National innovation fund",14,"More research points.",{ spendPct: 0.5, research: 0.3, growth_technology: 0.012 }),
  m("jobs","policy","Employment programmes",14,"Cuts unemployment at a price.",{ spendPct: 0.7, unemployment: -1.5, approval: 2 }),
  m("transit","policy","Public transport expansion",12,"Better urban connectivity.",{ spendPct: 0.6, connectivity: 6, envT: 4, approval: 2 }),
  m("family","policy","Family support",12,"Raises birth rate.",{ spendPct: 0.8, birth: 2, approval: 2 }),
  m("tourism","policy","Tourism promotion",8,"Attracts visitors.",{ spendPct: 0.2, growth_tourism: 0.025 }),
  m("farm","policy","Agricultural modernisation",10,"Higher farm yields.",{ spendPct: 0.4, growth_agriculture: 0.018 }),
  m("austerity","policy","Austerity programme",20,"Cuts costs, hurts demand and approval.",{ spendPct: -2, demand: -0.012, approval: -8, eduT: -3, healthT: -3 }),
  m("antiCorr","law","Anti-Corruption Act",30,"Independent prosecutors.",{ spendPct: 0.1, corruptionT: -15, institutions: 8 }),
  m("press","law","Free Press Act",22,"Accountability improves legitimacy.",{ legitimacy: 8, corruptionT: -6, stability: -2 }),
  m("labour","law","Labour Protection Law",20,"Happier workers, slightly higher unemployment.",{ approval: 5, unemployment: 0.6, stability: 3 }),
  m("deregulate","law","Market Liberalisation Act",22,"Faster growth, more environmental stress.",{ growth: 0.005, envT: -8, unemployment: -0.4, approval: -2 }),
  m("schooling","law","Compulsory Schooling Act",20,"Universal secondary education.",{ spendPct: 0.4, eduT: 8, birth: -0.8 }),
  m("cleanAir","law","Clean Air Law",18,"Healthier cities.",{ envT: 10, healthT: 3, growth_manufacturing: -0.003 }),
  m("emergency","law","Internal Security Law",25,"Order at the price of legitimacy.",{ stability: 8, legitimacy: -10, approval: -4, security: 8 }),
];

export interface Building { id: string; name: string; cost: number; months: number; iron: number; timber: number; desc: string; mods: Mods; needs?: "coast"|"river"|"fuel"|"nuclear"; }
const b = (id: string, name: string, cost: number, months: number, iron: number, timber: number, desc: string, mods: Mods, needs?: Building["needs"]): Building => ({ id, name, cost, months, iron, timber, desc, mods, needs });
/** cost is in millions for a 30,000M economy and scales with GDP. */
export const BUILDINGS: Building[] = [
  b("road","Roads",150,6,4,6,"+connectivity",{ connectivity: 2.5 }),
  b("highway","Highway",400,12,12,6,"++connectivity",{ connectivity: 4, growth_services: 0.001 }),
  b("rail","Railway",550,18,25,10,"Freight and passengers",{ connectivity: 4.5, growth_manufacturing: 0.0025 }),
  b("airport","Airport",500,18,15,5,"Tourism and trade",{ connectivity: 3, growth_tourism: 0.006, trade: 0.008 }),
  b("seaport","Seaport",550,20,20,12,"Trade (coast only)",{ connectivity: 3, trade: 0.02 },"coast"),
  b("thermal","Thermal Power Plant",450,15,18,4,"Energy +12, burns coal/gas",{ energy: 12, envT: -3 },"fuel"),
  b("solar","Solar & Wind Farm",500,12,10,4,"Clean energy +8",{ energy: 8, envT: 1 }),
  b("hydro","Hydroelectric Dam",700,30,30,10,"Energy +12 (river)",{ energy: 12, water: 4 },"river"),
  b("nuclear","Nuclear Power Station",1200,48,35,5,"Energy +28 (needs research)",{ energy: 28 },"nuclear"),
  b("water","Water Treatment",250,10,8,3,"Water +10",{ water: 10, healthT: 1.5 }),
  b("hospital","Hospital",300,14,8,8,"+health",{ healthT: 3, approval: 0.7 }),
  b("university","University",350,20,8,10,"+education, research",{ eduT: 3, research: 0.08 }),
  b("factory","Factory Complex",400,12,20,6,"Jobs and manufacturing",{ growth_manufacturing: 0.005, unemployment: -0.25, envT: -2 }),
  b("housing","Housing District",300,9,8,20,"Homes for 3% of founding population",{ housing: 0.03, approval: 0.4 }),
  b("research","Research Centre",500,18,10,6,"++research",{ research: 0.18, growth_technology: 0.004 }),
];

export interface Tech { id: string; cat: string; name: string; cost: number; pre: string[]; mods: Mods; }
const t = (id: string, cat: string, name: string, cost: number, pre: string[], mods: Mods): Tech => ({ id, cat, name, cost, pre, mods });
export const TECHS: Tech[] = [
  t("ag1","Agriculture","Improved Seeds",80,[],{ growth_agriculture: 0.008 }),
  t("ag2","Agriculture","Precision Irrigation",180,["ag1"],{ growth_agriculture: 0.01, water: 8 }),
  t("ag3","Agriculture","Smart Farming",360,["ag2","cp2"],{ growth_agriculture: 0.015 }),
  t("md1","Medicine","Mass Vaccination",90,[],{ healthT: 5, lifeExp: 2 }),
  t("md2","Medicine","Modern Diagnostics",200,["md1"],{ healthT: 6, lifeExp: 2 }),
  t("md3","Medicine","Genomic Medicine",450,["md2","cp2"],{ healthT: 7, lifeExp: 3 }),
  t("re1","Renewable Energy","Efficient Grids",100,[],{ energy: 8 }),
  t("re2","Renewable Energy","Advanced Photovoltaics",250,["re1"],{ energy: 14, envT: 5 }),
  t("re3","Renewable Energy","Grid Storage",480,["re2","mf2"],{ energy: 20, envT: 8 }),
  t("cp1","Computing","Electronic Computing",110,[],{ growth_technology: 0.01 }),
  t("cp2","Computing","National Networks",260,["cp1"],{ growth_technology: 0.015, growth_services: 0.005 }),
  t("cp3","Computing","Artificial Intelligence",600,["cp2"],{ growth: 0.006, research: 0.2 }),
  t("tr1","Transportation","Containerisation",100,[],{ trade: 0.02 }),
  t("tr2","Transportation","High-Speed Rail",300,["tr1"],{ connectivity: 10 }),
  t("tr3","Transportation","Autonomous Logistics",500,["tr2","cp2"],{ connectivity: 8, growth: 0.003 }),
  t("ev1","Environmental Science","Pollution Monitoring",80,[],{ envT: 6 }),
  t("ev2","Environmental Science","Ecosystem Restoration",220,["ev1"],{ envT: 12, growth_tourism: 0.006 }),
  t("mf1","Manufacturing","Automated Assembly",120,[],{ growth_manufacturing: 0.01 }),
  t("mf2","Manufacturing","Advanced Materials",280,["mf1"],{ growth_manufacturing: 0.01, growth_construction: 0.008 }),
  t("nu","Manufacturing","Nuclear Engineering",320,["mf1","cp1"],{ research: 0.05 }),
  t("sp1","Space Science","Sounding Rockets",200,["cp1"],{ approval: 2, growth_technology: 0.004 }),
  t("sp2","Space Science","Satellite Programme",500,["sp1","mf2"],{ approval: 3, growth: 0.003, security: 6 }),
];

export const RESOURCE_INFO: Record<Res, { label: string; cons: number; cap: number; price: number; renew: boolean; color: string }> = {
  oil: { label: "Oil", cons: 100, cap: 40, price: 7, renew: false, color: "#111111" },
  gas: { label: "Natural gas", cons: 80, cap: 35, price: 5, renew: false, color: "#67e8f9" },
  coal: { label: "Coal", cons: 80, cap: 40, price: 3, renew: false, color: "#525252" },
  iron: { label: "Iron", cons: 60, cap: 30, price: 4, renew: false, color: "#b45309" },
  copper: { label: "Copper", cons: 30, cap: 18, price: 6, renew: false, color: "#f97316" },
  gold: { label: "Gold", cons: 3, cap: 5, price: 40, renew: false, color: "#fde047" },
  uranium: { label: "Uranium", cons: 4, cap: 5, price: 30, renew: false, color: "#a3e635" },
  timber: { label: "Timber", cons: 80, cap: 35, price: 2, renew: true, color: "#166534" },
  water: { label: "Freshwater", cons: 100, cap: 45, price: 1, renew: true, color: "#3b82f6" },
  farmland: { label: "Farm produce", cons: 150, cap: 50, price: 3, renew: true, color: "#eab308" },
};

export const ORGS = [
  { id: "forum", name: "Concord of Nations", need: 0, fee: 0.05, mods: { legitimacy: 5, stability: 1 } as Mods },
  { id: "trade", name: "Meridian Trade Organisation", need: 1, fee: 0.1, mods: { trade: 0.04, growth: 0.002 } as Mods },
  { id: "science", name: "International Science Union", need: 2, fee: 0.15, mods: { research: 0.2, eduT: 3 } as Mods },
];

export const MINISTRIES: Record<string, string> = {
  finance: "Finance", interior: "Interior", foreign: "Foreign Affairs", defence: "Defence", education: "Education", health: "Health",
};

export const gdpOf = (g: Game) => Object.values(g.econ.sectors).reduce((a, v) => a + v, 0) * (1 + g.econ.gap);
export const popOf = (g: Game) => g.pop.young + g.pop.adult + g.pop.senior;

export const ACHIEVEMENTS: { id: string; name: string; desc: string; progress: (g: Game) => number }[] = [
  { id: "election", name: "First Election", desc: "Win an election.", progress: g => g.counters.elections },
  { id: "power", name: "Economic Powerhouse", desc: "Triple your founding GDP.", progress: g => (gdpOf(g) - g.gdp0) / (2 * g.gdp0) },
  { id: "green", name: "Green Nation", desc: "Environment score of 80.", progress: g => g.social.env / 80 },
  { id: "industry", name: "Industrial Revolution", desc: "Complete 8 factory levels.", progress: g => g.buildings.filter(x => x.type === "factory").reduce((a, x) => a + x.level, 0) / 8 },
  { id: "infra", name: "Infrastructure Master", desc: "Complete 30 infrastructure levels.", progress: g => g.buildings.reduce((a, x) => a + x.level, 0) / 30 },
  { id: "science", name: "Scientific Pioneer", desc: "Research 12 technologies.", progress: g => g.research.done.length / 12 },
  { id: "diplomacy", name: "Diplomatic Success", desc: "Sign 5 agreements.", progress: g => g.counters.treaties / 5 },
  { id: "population", name: "Population Milestone", desc: "Grow population by 50%.", progress: g => (popOf(g) - g.pop0) / (0.5 * g.pop0) },
  { id: "debtfree", name: "Debt-Free Nation", desc: "Repay all national debt.", progress: g => g.econ.debt < 1 ? 1 : 1 - Math.min(1, g.econ.debt / gdpOf(g)) },
  { id: "century", name: "Century of Stability", desc: "1200 consecutive months with stability above 50.", progress: g => g.politics.stableStreak / 1200 },
];