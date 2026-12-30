import { useEffect, useMemo, useRef, useState } from "react";
import { BIOMES, BIOME_COLORS, H, N, W, getMap, type MapData } from "../game/mapgen";
import { BUILDINGS, RESOURCE_INFO } from "../game/data";
import { RES, type Game } from "../game/types";

const C = 6;
export const LAYERS = ["political","terrain","elevation","climate","resource","population","infrastructure"] as const;
export type Layer = typeof LAYERS[number];
const climateOf = (m: MapData, i: number) => {
  const t = m.temp[i], w = m.moist[i];
  return t < 0.3 ? 0 : w < 0.38 ? 1 : t > 0.65 ? 2 : w > 0.55 ? 3 : 4;
};
const CLIMATES: [string, string][] = [["Polar / alpine","#bcd3e0"],["Arid","#d0a75b"],["Tropical","#23895a"],["Oceanic","#4f8f7a"],["Continental","#96a35a"]];

function baseColor(g: Game, m: MapData, i: number, layer: Layer): string {
  const b = m.biome[i];
  if (b === 0) return "#0d2a45";
  if (b === 1) return "#2f78a8";
  const o = m.owner[i];
  if (layer === "terrain") return BIOME_COLORS[b];
  if (layer === "elevation") {
    const e = Math.max(0, Math.min(1, (m.elev[i] - 0.4) / 0.75));
    return `hsl(${110 - e * 100},${45 - e * 20}%,${25 + e * 55}%)`;
  }
  if (layer === "climate") return CLIMATES[climateOf(m, i)][1];
  if (o !== 1) return layer === "political" ? (g.neighbours[o - 2]?.color ?? "#555") : "#333d4a";
  const r = g.regions[m.region[i]];
  if (layer === "political") return `hsl(${95 + (m.region[i] * 13) % 70},30%,${34 + (m.region[i] % 3) * 6}%)`;
  if (layer === "population") {
    const cells = r.share * 100;
    return `hsl(${48 - Math.min(48, cells * 1.6)},75%,${Math.max(22, 68 - cells * 1.3)}%)`;
  }
  if (layer === "infrastructure") return `hsl(195,${20 + r.development / 2}%,${16 + r.development * 0.3}%)`;
  return "#4d5a48";
}

export function MapView({ game, layer, selected, onPick, height = 520 }:
  { game: Game; layer: Layer; selected?: number; onPick?: (cell: number) => void; height?: number }) {
  const map = useMemo(() => getMap(game.params), [game.params]);
  const ref = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState({ z: 1, x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const [hover, setHover] = useState("");

  // Only the data that affects the base colouring triggers a repaint.
  const baseKey = layer + game.regions.map(r => `${r.share.toFixed(2)}${r.development.toFixed(0)}`).join();
  const base = useMemo(() => {
    const cv = document.createElement("canvas"); cv.width = W * C; cv.height = H * C;
    const x = cv.getContext("2d")!;
    for (let i = 0; i < N; i++) {
      const px = (i % W) * C, py = Math.floor(i / W) * C;
      x.fillStyle = baseColor(game, map, i, layer); x.fillRect(px, py, C, C);
      if (map.biome[i] > 1 && i > W && i % W > 0) { // hill shading
        const s = (map.elev[i] - map.elev[i - W - 1]) * 2.2;
        x.fillStyle = s > 0 ? `rgba(255,255,255,${Math.min(0.25, s)})` : `rgba(0,0,0,${Math.min(0.35, -s)})`;
        x.fillRect(px, py, C, C);
      }
    }
    return cv;
  }, [map, baseKey]); // eslint-disable-line

  useEffect(() => {
    const x = ref.current!.getContext("2d")!;
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = "#081a2e"; x.fillRect(0, 0, W * C, H * C);
    x.setTransform(view.z, 0, 0, view.z, view.x, view.y);
    x.drawImage(base, 0, 0);
    x.strokeStyle = "#5fc3e8"; x.lineCap = "round"; x.lineJoin = "round"; x.lineWidth = 1.8;
    const pt = (i: number): [number, number] => [(i % W) * C + C / 2, Math.floor(i / W) * C + C / 2];
    for (const path of map.rivers) { x.beginPath(); path.forEach((i, k) => (k ? x.lineTo(...pt(i)) : x.moveTo(...pt(i)))); x.stroke(); }
    // Coastlines, national and regional borders
    for (let i = 0; i < N; i++) {
      const px = (i % W) * C, py = Math.floor(i / W) * C;
      for (const [n, vertical] of [[i % W < W - 1 ? i + 1 : -1, true], [i < N - W ? i + W : -1, false]] as [number, boolean][]) {
        if (n < 0) continue;
        const a = map.owner[i], b = map.owner[n];
        let style = "";
        if ((map.biome[i] === 0) !== (map.biome[n] === 0)) style = "#d8cfa8";
        else if (a !== b && a >= 0 && b >= 0) style = a === 1 || b === 1 ? "#f5cf6a" : "#1b2230";
        else if (a === 1 && map.region[i] !== map.region[n]) style = "rgba(255,255,255,.45)";
        if (!style) continue;
        x.strokeStyle = style; x.lineWidth = style === "#f5cf6a" ? 2 : 0.8; x.beginPath();
        if (vertical) { x.moveTo(px + C, py); x.lineTo(px + C, py + C); } else { x.moveTo(px, py + C); x.lineTo(px + C, py + C); }
        x.stroke();
      }
    }
    if (selected !== undefined) {
      x.fillStyle = "rgba(34,211,238,.25)";
      for (let i = 0; i < N; i++) if (map.region[i] === selected) x.fillRect((i % W) * C, Math.floor(i / W) * C, C, C);
    }
    if (layer === "resource") for (const d of map.deposits) {
      x.fillStyle = RESOURCE_INFO[d.type].color; x.strokeStyle = "#fff"; x.lineWidth = 0.7;
      x.beginPath(); x.arc(...pt(d.cell), 1.5 + d.size, 0, 7); x.fill(); x.stroke();
    }
    const text = (s: string, i: number, size: number, color = "#fff") => {
      const [a, b] = pt(i); x.font = `${size}px Georgia`; x.textAlign = "center"; x.lineWidth = 3;
      x.strokeStyle = "rgba(0,0,0,.75)"; x.strokeText(s, a, b); x.fillStyle = color; x.fillText(s, a, b);
    };
    if (layer === "infrastructure") {
      const linked = (type: string, color: string, width: number, dash: number[]) => {
        for (const b of game.buildings.filter(v => v.type === type)) {
          const to = b.region === 0 ? b.cell : map.cities[0], from = map.cities[b.region];
          x.strokeStyle = color; x.lineWidth = width; x.setLineDash(dash);
          x.beginPath(); x.moveTo(...pt(from)); x.lineTo(...pt(b.cell)); x.lineTo(...pt(to)); x.stroke(); x.setLineDash([]);
        }
      };
      linked("road", "#d6d3c4", 1.2, []); linked("highway", "#fbbf24", 2.5, []); linked("rail", "#111", 2, [6, 4]);
      for (const b of [...game.buildings.map(b => ({ ...b, done: true })), ...game.projects.map(p => ({ ...p, level: 0, done: false }))]) {
        const def = BUILDINGS.find(d => d.id === b.type)!;
        text(`${def.name.split(" ")[0]}${b.done ? " " + b.level : " ⚒"}`, b.cell, 9, b.done ? "#a5f3fc" : "#fcd34d");
      }
    }
    map.cities.forEach((c, k) => {
      x.fillStyle = k ? "#fff" : "#f5cf6a"; x.beginPath(); x.arc(...pt(c), k ? 3 : 5, 0, 7); x.fill();
      text(`${k ? "" : "★ "}${game.regions[k].city}`, c - W * 2, k ? 10 : 13);
    });
    if (layer === "political") game.neighbours.forEach((n, k) => {
      let sx = 0, sy = 0, count = 0;
      for (let i = 0; i < N; i++) if (map.owner[i] === k + 2) { sx += i % W; sy += Math.floor(i / W); count++; }
      if (count) text(n.name.toUpperCase(), Math.round(sy / count) * W + Math.round(sx / count), 12, "#e2e8f0");
    });
  }, [base, view, selected, game, layer, map]);

  const toCanvas = (e: { clientX: number; clientY: number }) => {
    const r = ref.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (W * C) / r.width, y: (e.clientY - r.top) * (H * C) / r.height };
  };
  const cellAt = (e: { clientX: number; clientY: number }) => {
    const p = toCanvas(e), cx = Math.floor((p.x - view.x) / view.z / C), cy = Math.floor((p.y - view.y) / view.z / C);
    return cx >= 0 && cy >= 0 && cx < W && cy < H ? cy * W + cx : -1;
  };
  const zoom = (factor: number, at = { x: W * C / 2, y: H * C / 2 }) => setView(v => {
    const z = Math.max(1, Math.min(8, v.z * factor)), k = z / v.z;
    return z === 1 ? { z: 1, x: 0, y: 0 } : { z, x: at.x - (at.x - v.x) * k, y: at.y - (at.y - v.y) * k };
  });
  useEffect(() => {
    const el = ref.current!;
    const wheel = (e: WheelEvent) => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, toCanvas(e)); };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);

  const legend: [string, string][] = layer === "terrain" ? BIOMES.map((b, i) => [b, BIOME_COLORS[i]])
    : layer === "climate" ? CLIMATES
    : layer === "resource" ? RES.map(r => [RESOURCE_INFO[r].label, RESOURCE_INFO[r].color])
    : layer === "elevation" ? [["Lowland","hsl(110,45%,25%)"],["Upland","hsl(60,35%,52%)"],["Summit","hsl(10,25%,80%)"]]
    : layer === "population" ? [["Sparse","hsl(45,75%,60%)"],["Dense","hsl(0,75%,25%)"]]
    : layer === "infrastructure" ? [["Roads","#d6d3c4"],["Highway","#fbbf24"],["Rail","#111"],["Built","#a5f3fc"],["Building","#fcd34d"]]
    : [["National border","#f5cf6a"],["Your regions","#5f7d4a"],["River","#5fc3e8"],["Coast","#d8cfa8"],["Capital ★","#f5cf6a"]];

  return (<div>
    <div className="relative mx-auto" style={{ maxWidth: height * W / H }}>
      <canvas ref={ref} width={W * C} height={H * C} className="w-full rounded border border-amber-200/30 cursor-crosshair touch-none"
        onPointerDown={e => { drag.current = { ...toCanvas(e), moved: false }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={e => {
          const d = drag.current;
          if (d) {
            const p = toCanvas(e), dx = p.x - d.x, dy = p.y - d.y;
            if (d.moved || Math.abs(dx) + Math.abs(dy) > 5) { drag.current = { ...p, moved: true }; setView(v => ({ ...v, x: v.x + dx, y: v.y + dy })); }
          }
          const i = cellAt(e);
          if (i >= 0) {
            const o = map.owner[i];
            setHover(`${BIOMES[map.biome[i]]} · ${CLIMATES[climateOf(map, i)][0]}${o === 1 ? " · " + game.regions[map.region[i]].name : o > 1 ? " · " + game.neighbours[o - 2]?.name : ""}`);
          }
        }}
        onPointerUp={e => { if (drag.current && !drag.current.moved) { const i = cellAt(e); if (i >= 0) onPick?.(i); } drag.current = null; }} />
      <div className="absolute top-2 right-2 flex flex-col gap-1">
        <button className="btn bg-slate-900/80" onClick={() => zoom(1.4)}>+</button>
        <button className="btn bg-slate-900/80" onClick={() => zoom(1 / 1.4)}>−</button>
        <button className="btn bg-slate-900/80" onClick={() => setView({ z: 1, x: 0, y: 0 })}>⟲</button>
      </div>
    </div>
    <div className="text-xs text-cyan-200 h-4 mt-1">{hover}</div>
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] mt-1">
      {legend.map(([l, c]) => <span key={l} className="flex items-center gap-1"><i className="w-3 h-3 inline-block rounded-sm border border-white/30" style={{ background: c }} />{l}</span>)}
    </div>
  </div>);
}