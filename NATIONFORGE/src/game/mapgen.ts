import { Rng, hashSeed } from "./rng";
import { RES, type GenParams, type Res } from "./types";

export const W = 160, H = 110, N = W * H;
export const BIOMES = ["Ocean","Lake","Plains","Forest","Rainforest","Desert","Hills","Mountains","Snow peaks","Tundra","Valley","Steppe"] as const;
export const BIOME_COLORS = ["#10314f","#2f78a8","#7d9a58","#3f6b43","#245c3c","#c7aa6b","#8b8455","#7a6b5d","#dfe6e8","#8f9c93","#5f9a63","#a9a266"];

export interface MapData {
  elev: Float32Array; temp: Float32Array; moist: Float32Array; biome: Uint8Array;
  owner: Int8Array;   // -1 water, 0 unclaimed, 1 player, 2+ neighbours
  region: Int8Array; rivers: number[][]; river: Uint8Array; coast: Uint8Array;
  deposits: { cell: number; type: Res; size: number }[]; cities: number[]; location: string;
}

export const neigh = (i: number) => {
  const x = i % W, out: number[] = [];
  if (x > 0) out.push(i - 1);
  if (x < W - 1) out.push(i + 1);
  if (i >= W) out.push(i - W);
  if (i < N - W) out.push(i + W);
  return out;
};
const dist = (a: number, b: number) => {
  const dx = (a % W) - (b % W), dy = Math.floor(a / W) - Math.floor(b / W);
  return Math.sqrt(dx * dx + dy * dy);
};

// Value noise using only exact arithmetic, so a seed gives the same map everywhere.
function noise(seed: number) {
  const h = (x: number, y: number) => {
    let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ seed;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const one = (x: number, y: number) => {
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = h(x0, y0) + (h(x0 + 1, y0) - h(x0, y0)) * sx;
    const b = h(x0, y0 + 1) + (h(x0 + 1, y0 + 1) - h(x0, y0 + 1)) * sx;
    return a + (b - a) * sy;
  };
  return (x: number, y: number) => {
    let v = 0, amp = 0.5, f = 1;
    for (let o = 0; o < 5; o++) { v += one(x * f + o * 17, y * f + o * 31) * amp; amp *= 0.5; f *= 2; }
    return v / 0.96875;
  };
}

class Heap {
  a: [number, number][] = [];
  push(k: number, v: number) {
    const a = this.a; let i = a.length; a.push([k, v]);
    while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= k) break; a[i] = a[p]; i = p; }
    a[i] = [k, v];
  }
  pop(): number {
    const a = this.a, top = a[0][1], last = a.pop()!;
    if (a.length) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1; if (c >= a.length) break;
        if (c + 1 < a.length && a[c + 1][0] < a[c][0]) c++;
        if (a[c][0] >= last[0]) break;
        a[i] = a[c]; i = c;
      }
      a[i] = last;
    }
    return top;
  }
}

/** Cheapest-path expansion from several seeds, limited to passable cells and per-owner quota. */
function grow(seeds: number[], ok: (i: number) => boolean, cost: (i: number) => number, quota: number[]) {
  const own = new Int8Array(N).fill(-1), heap = new Heap(), count = seeds.map(() => 0);
  const q: [number, number, number][] = [];
  const add = (c: number, i: number, s: number) => { heap.push(c, q.length); q.push([i, s, c]); };
  seeds.forEach((s, k) => add(0, s, k));
  while (heap.a.length) {
    const [i, s, c] = q[heap.pop()];
    if (own[i] >= 0 || count[s] >= quota[s]) continue;
    own[i] = s; count[s]++;
    for (const n of neigh(i)) if (own[n] < 0 && ok(n)) add(c + cost(n), n, s);
  }
  return own;
}

export function generateMap(p: GenParams): MapData {
  const rng = new Rng(hashSeed(p.seed + "|map"));
  const nE = noise(rng.int(1, 1e9)), nM = noise(rng.int(1, 1e9)), nR = noise(rng.int(1, 1e9)), nW = noise(rng.int(1, 1e9));
  const location = p.location === "random" ? rng.pick(["coastal","coastal","island","landlocked","archipelago"]) : p.location;
  const elev = new Float32Array(N), temp = new Float32Array(N), moist = new Float32Array(N), biome = new Uint8Array(N);
  const side = rng.int(0, 3);
  // Mountain ranges follow line segments, so they form chains.
  const ranges = Array.from({ length: p.terrain === "flat" ? 1 : p.terrain === "mountainous" ? 4 : 2 }, () =>
    [rng.range(20, 140), rng.range(15, 95), rng.range(20, 140), rng.range(15, 95)]);
  const segDist = (x: number, y: number, [ax, ay, bx, by]: number[]) => {
    const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    const ex = x - ax - t * dx, ey = y - ay - t * dy;
    return Math.sqrt(ex * ex + ey * ey);
  };
  const mAmp = p.mountains * (p.terrain === "mountainous" ? 1.4 : p.terrain === "flat" ? 0.35 : 1);
  const sea = location === "landlocked" ? -1 : p.seaLevel;

  for (let i = 0; i < N; i++) {
    const x = i % W, y = Math.floor(i / W), u = x / (W - 1), v = y / (H - 1);
    const wx = x + (nW(x / 22, y / 22) - 0.5) * 24, wy = y + (nW(y / 22 + 9, x / 22) - 0.5) * 24;
    let e = nE(wx / 38, wy / 38);
    const dx = (u - 0.5) * 2, dy = (v - 0.5) * 2, r = Math.sqrt(dx * dx + dy * dy);
    if (location === "island") e += 0.22 - r * 0.45;
    else if (location === "archipelago") e = nE(wx / 20, wy / 20) + 0.08 - r * 0.22;
    else if (location === "coastal") e += 0.22 - [u, 1 - u, v, 1 - v].map(z => 1 - z)[side] * 0.4;
    else e += 0.1;
    const md = Math.min(...ranges.map(s => segDist(wx, wy, s)));
    if (e > sea) e += Math.max(0, 1 - md / 11) * (0.25 + nR(x / 7, y / 7) * 0.4) * mAmp;
    elev[i] = e;
  }

  // Priority-flood: every land cell gets a downhill route (parent) and depressions become lakes.
  const filled = new Float32Array(N), parent = new Int32Array(N).fill(-1), seen = new Uint8Array(N), heap = new Heap();
  for (let i = 0; i < N; i++) {
    const x = i % W;
    if (elev[i] <= sea || x === 0 || x === W - 1 || i < W || i >= N - W) { seen[i] = 1; filled[i] = elev[i]; heap.push(elev[i], i); }
  }
  while (heap.a.length) {
    const c = heap.pop();
    for (const n of neigh(c)) if (!seen[n]) {
      seen[n] = 1; parent[n] = c; filled[n] = Math.max(elev[n], filled[c] + 0.00001); heap.push(filled[n], n);
    }
  }
  const water = new Uint8Array(N); // 1 ocean, 2 lake
  for (let i = 0; i < N; i++) water[i] = elev[i] <= sea ? 1 : filled[i] - elev[i] > 0.03 ? 2 : 0;

  const coast = new Uint8Array(N), near = new Float32Array(N).fill(30);
  let front: number[] = [];
  for (let i = 0; i < N; i++) {
    if (water[i]) { near[i] = 0; front.push(i); }
    else if (neigh(i).some(n => water[n] === 1)) coast[i] = 1;
  }
  for (let d = 1; d < 25 && front.length; d++) {
    const next: number[] = [];
    for (const c of front) for (const n of neigh(c)) if (near[n] > d) { near[n] = d; next.push(n); }
    front = next;
  }

  const baseT = { tropical: 0.85, arid: 0.75, temperate: 0.55, cold: 0.25, random: rng.range(0.3, 0.8) }[p.climate];
  const baseM = { tropical: 0.22, arid: -0.3, temperate: 0.04, cold: -0.02, random: rng.range(-0.15, 0.15) }[p.climate]
    + (p.terrain === "forested" ? 0.14 : 0);
  for (let i = 0; i < N; i++) {
    const x = i % W, y = Math.floor(i / W);
    temp[i] = baseT + (y / H - 0.5) * 0.3 - Math.max(0, elev[i] - 0.6) * 0.8;
    moist[i] = nM(x / 28, y / 28) + baseM + Math.max(0, 1 - near[i] / 20) * 0.12;
  }

  // Rivers: from wet high ground, follow the drainage parents to the sea or map edge.
  const river = new Uint8Array(N), rivers: number[][] = [], sources: number[] = [];
  for (let tries = 0; tries < 4000 && rivers.length < p.rivers; tries++) {
    const s = rng.int(0, N - 1);
    if (water[s] || elev[s] < (tries < 2000 ? 0.68 : 0.55) || river[s] || sources.some(o => dist(o, s) < 12)) continue;
    const path = [s]; let c = s;
    while (parent[c] >= 0 && water[c] !== 1) { c = parent[c]; path.push(c); if (river[c]) break; }
    if (path.length < 8) continue;
    path.forEach(k => { if (!water[k]) { river[k] = 1; moist[k] += 0.15; } });
    sources.push(s); rivers.push(path);
  }

  for (let i = 0; i < N; i++) {
    const e = elev[i], t = temp[i], m = moist[i];
    let b: number;
    if (water[i]) b = water[i] === 1 ? 0 : 1;
    else if (e > 1.0) b = 8;
    else if (e > 0.8) b = 7;
    else if (river[i] && [i - 4, i + 4, i - 4 * W, i + 4 * W].some(n => n >= 0 && n < N && elev[n] > e + 0.12)) b = 10;
    else if (e > 0.66) b = 6;
    else if (t < 0.28) b = 9;
    else if (m < 0.34 && t > 0.5) b = 5;
    else if (m < 0.43) b = 11;
    else if (m > 0.68 && t > 0.65) b = 4;
    else if (m > 0.57) b = 3;
    else b = 2;
    biome[i] = b;
  }

  // Territory: player first (limited quota), neighbours share the remaining land.
  const land: number[] = [];
  for (let i = 0; i < N; i++) if (water[i] !== 1) land.push(i);
  const cx = Math.floor(H / 2) * W + W / 2;
  const score = (i: number) => dist(i, cx) - (river[i] ? 8 : 0) - (coast[i] ? 4 : 0) + (biome[i] >= 5 && biome[i] !== 10 ? 12 : 0);
  const capital = land.reduce((a, i) => (!water[i] && score(i) < score(a) ? i : a), land[0]);
  const frac = { small: 0.1, medium: 0.18, large: 0.28, huge: 0.4 }[p.size];
  const terrainCost = (i: number) => 1 + (biome[i] === 7 || biome[i] === 8 ? 3 : 0) + (river[i] ? 1 : 0) + nW(i % W / 5, i / W / 5) * 3;
  const mine = grow([capital], i => water[i] !== 1, terrainCost, [Math.floor(land.length * frac)]);
  const owner = new Int8Array(N).fill(-1);
  for (const i of land) owner[i] = mine[i] === 0 ? 1 : 0;
  // Islands too small for the quota: claim nearest remaining land.
  let have = land.filter(i => owner[i] === 1).length;
  const min = Math.floor(land.length * frac * 0.8);
  if (have < min) for (const i of land.filter(k => !owner[k]).sort((a, b) => dist(a, capital) - dist(b, capital))) {
    if (have++ >= min) break; owner[i] = 1;
  }
  const rest = land.filter(i => !owner[i]);
  const seeds: number[] = [];
  for (let k = 0; k < p.neighbours && rest.length; k++) {
    let best = rest[0], bd = -1;
    for (let t = 0; t < 200; t++) {
      const c = rng.pick(rest);
      const d = seeds.length ? Math.min(...seeds.map(s => dist(s, c))) - dist(c, capital) * 0.4 : -dist(c, capital);
      if (d > bd || bd === -1) { bd = d; best = c; }
    }
    seeds.push(best);
  }
  const theirs = grow(seeds, i => owner[i] === 0, terrainCost, seeds.map(() => N));
  for (const i of rest) if (seeds.length) {
    owner[i] = theirs[i] >= 0 ? theirs[i] + 2
      : seeds.map((s, k) => [dist(s, i), k]).sort((a, b) => a[0] - b[0])[0][1] + 2;
  }

  // Administrative regions: spread seeds apart, region 0 holds the capital.
  const own = land.filter(i => owner[i] === 1 && !water[i]);
  const rs = [capital];
  while (rs.length < p.regions) {
    let best = own[0], bd = -1;
    for (const c of own) { const d = Math.min(...rs.map(s => dist(s, c))); if (d > bd) { bd = d; best = c; } }
    rs.push(best);
  }
  const grown = grow(rs, i => owner[i] === 1, terrainCost, rs.map(() => N));
  const region = new Int8Array(N).fill(-1);
  for (const i of land) if (owner[i] === 1)
    region[i] = grown[i] >= 0 ? grown[i] : rs.map((s, k) => [dist(s, i), k]).sort((a, b) => a[0] - b[0])[0][1];

  const cities = rs.map((s, k) => {
    if (k === 0) return capital;
    const cells = own.filter(i => region[i] === k);
    const val = (i: number) => (river[i] ? 6 : 0) + (coast[i] ? 5 : 0) - elev[i] * 10 - dist(i, s) * 0.3;
    return cells.reduce((a, i) => (val(i) > val(a) ? i : a), cells[0] ?? s);
  });

  const deposits: MapData["deposits"] = [];
  const suit: Record<Res, (i: number) => boolean> = {
    oil: i => [2, 5, 11, 9].includes(biome[i]) && elev[i] < 0.62, gas: i => [2, 5, 9, 11].includes(biome[i]),
    coal: i => [6, 3, 9].includes(biome[i]), iron: i => [6, 7, 11].includes(biome[i]), copper: i => [6, 7, 5].includes(biome[i]),
    gold: i => [7, 6, 10].includes(biome[i]), uranium: i => [7, 5, 9].includes(biome[i]), timber: i => [3, 4].includes(biome[i]),
    water: i => river[i] === 1, farmland: i => [2, 10].includes(biome[i]) || (river[i] === 1 && elev[i] < 0.65),
  };
  for (const type of RES) {
    const cells = land.filter(i => water[i] !== 2 && suit[type](i));
    const common = type === "timber" || type === "water" || type === "farmland";
    const count = cells.length ? Math.round((common ? 22 : type === "gold" || type === "uranium" ? 5 : 11) * p.abundance) : 0;
    for (let k = 0; k < count; k++) deposits.push({ cell: rng.pick(cells), type, size: rng.int(1, 3) });
  }
  return { elev, temp, moist, biome, owner, region, rivers, river, coast, deposits, cities, location };
}

const cache = new Map<string, MapData>();
export function getMap(p: GenParams) {
  const key = JSON.stringify(p);
  let m = cache.get(key);
  if (!m) { m = generateMap(p); cache.set(key, m); }
  return m;
}