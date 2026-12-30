export const SECTORS = ["agriculture","manufacturing","technology","energy","tourism","mining","construction","services"] as const;
export type Sector = typeof SECTORS[number];
export const RES = ["oil","gas","coal","iron","copper","gold","uranium","timber","water","farmland"] as const;
export type Res = typeof RES[number];
export type GovId = "democracy"|"constMonarchy"|"absMonarchy"|"presidential"|"parliamentary"|"oneParty"|"federal";

export interface GenParams {
  seed: string; name: string;
  size: "small"|"medium"|"large"|"huge";
  population: "tiny"|"modest"|"large"|"vast";
  climate: "random"|"tropical"|"arid"|"temperate"|"cold";
  terrain: "balanced"|"mountainous"|"flat"|"forested";
  location: "random"|"coastal"|"island"|"landlocked"|"archipelago";
  abundance: number; development: "developing"|"emerging"|"developed";
  government: GovId | "random";
  mountains: number; seaLevel: number; rivers: number; neighbours: number; regions: number; startYear: number; // 0 = random
}
export interface FlagDesign { layout: string; colors: string[]; emblem: string; }
export interface Identity {
  name: string; motto: string; language: string; currency: string; symbol: string; animal: string;
  anthem: string; leader: string; flag: FlagDesign; location: string; area: number;
}
export type Priority = "none"|"industry"|"agriculture"|"services"|"environment";
export interface Region {
  name: string; city: string; share: number; terrain: string; resources: Res[];
  development: number; priority: Priority; zones: number; serviceLevel: number; coastal: boolean; river: boolean;
}
export interface Built { type: string; region: number; cell: number; level: number; }
export interface Project { id: number; type: string; region: number; cell: number; left: number; total: number; monthly: number; }
export interface ResState { reserves: number; level: number; production: number; consumption: number; stock: number; price: number; export: boolean; value: number; }
export interface Minister { name: string; skill: number; integrity: number; }
export interface Party { name: string; ideology: string; support: number; }
export type Mods = Record<string, number>;
export interface TimedMod { label: string; months: number; mods: Mods; }
export interface Neighbour {
  name: string; government: GovId; gdp: number; military: number; resources: Res[]; relation: number;
  embassy: boolean; trade: boolean; pact: boolean; alliance: boolean; cooldown: number; color: string;
}
export interface Pending { id: string; target: number; }
export interface News { month: number; text: string; tone: "good"|"bad"|"info"; }
export interface Snap {
  month: number; gdp: number; pop: number; inflation: number; unemployment: number; revenue: number; spending: number;
  debt: number; production: number; education: number; health: number; approval: number; growth: number; environment: number;
}
export interface Report { year: number; text: string[]; }

export interface Game {
  version: 1; id: string; saveName: string; updated: number; params: GenParams; identity: Identity;
  government: GovId; month: number; rng: number; gdp0: number; pop0: number;
  regions: Region[];
  pop: { young: number; adult: number; senior: number };
  social: { birth: number; death: number; life: number; urban: number; edu: number; health: number; env: number; housing: number };
  econ: {
    sectors: Record<Sector, number>; gap: number; inflation: number; unemployment: number; currency: number; rate: number;
    taxes: { income: number; corporate: number; consumption: number; tariff: number };
    budget: Record<string, number>; subsidy: { sector: Sector; pct: number };
    treasury: number; debt: number; revenue: number; expenditure: number; exports: number; imports: number; growth: number;
    energy: number; water: number; importCurb: boolean; exportPromo: boolean;
  };
  resources: Record<Res, ResState>;
  politics: {
    approval: number; stability: number; legitimacy: number; institutions: number; corruption: number; capital: number;
    parties: Party[]; cabinet: Record<string, Minister | null>; candidates: Minister[]; measures: string[];
    nextElection: number; campaign: number; badMonths: number; stableStreak: number;
  };
  research: { done: string[]; active: string | null; progress: Record<string, number> };
  buildings: Built[]; projects: Project[]; nextId: number;
  neighbours: Neighbour[]; orgs: string[];
  defence: { personnel: number; readiness: number; equipment: number; border: number; preparedness: number; security: number;
    alloc: { training: number; equipment: number; logistics: number; border: number; emergency: number } };
  pending: Pending[]; cooldowns: Record<string, number>; timed: TimedMod[];
  news: News[]; history: Snap[]; reports: Report[]; achievements: Record<string, number>;
  counters: { elections: number; treaties: number; crisesResolved: number };
  gameOver: string | null;
}