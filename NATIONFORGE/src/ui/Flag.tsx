import type { FlagDesign } from "../game/types";

function Emblem({ kind, x, y, color }: { kind: string; x: number; y: number; color: string }) {
  const star = (cx: number, cy: number, r: number, k = 0) => (
    <polygon key={k} fill={color} points={Array.from({ length: 10 }, (_, i) => {
      const a = (Math.PI * i) / 5 - Math.PI / 2, d = i % 2 ? r * 0.42 : r;
      return `${cx + Math.cos(a) * d},${cy + Math.sin(a) * d}`;
    }).join(" ")} />);
  if (kind === "star") return star(x, y, 11);
  if (kind === "stars") return <>{[-18, 0, 18].map((d, i) => star(x + d, y, 7, i))}</>;
  if (kind === "circle") return <circle cx={x} cy={y} r={10} fill={color} />;
  if (kind === "ring") return <circle cx={x} cy={y} r={10} fill="none" stroke={color} strokeWidth={3} />;
  if (kind === "sun") return <g stroke={color} strokeWidth={2}><circle cx={x} cy={y} r={6} fill={color} />
    {Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6; return <line key={i} x1={x + Math.cos(a) * 8} y1={y + Math.sin(a) * 8} x2={x + Math.cos(a) * 13} y2={y + Math.sin(a) * 13} />; })}</g>;
  if (kind === "crescent") return <path fill={color} d={`M ${x + 6} ${y - 9} A 11 11 0 1 0 ${x + 6} ${y + 9} A 9 9 0 1 1 ${x + 6} ${y - 9}`} />;
  if (kind === "triangle") return <polygon fill={color} points={`${x},${y - 11} ${x + 11},${y + 8} ${x - 11},${y + 8}`} />;
  if (kind === "diamond") return <polygon fill={color} points={`${x},${y - 12} ${x + 9},${y} ${x},${y + 12} ${x - 9},${y}`} />;
  return null;
}

export function Flag({ flag, width = 90 }: { flag: FlagDesign; width?: number }) {
  const [a, b, c] = flag.colors;
  let body, ex = 45, ey = 30;
  const bg = <rect width={90} height={60} fill={a} />;
  switch (flag.layout) {
    case "horizontal": body = <>{bg}<rect y={20} width={90} height={20} fill={b} /><rect y={40} width={90} height={20} fill={c} /></>; break;
    case "vertical": body = <>{bg}<rect x={30} width={30} height={60} fill={b} /><rect x={60} width={30} height={60} fill={c} /></>; break;
    case "bicolor": body = <>{bg}<rect y={30} width={90} height={30} fill={b} /></>; break;
    case "cross": body = <>{bg}<rect x={37} width={16} height={60} fill={b} /><rect y={22} width={90} height={16} fill={b} /></>; break;
    case "nordic": body = <>{bg}<rect x={24} width={12} height={60} fill={b} /><rect y={24} width={90} height={12} fill={b} /></>; ex = 30; break;
    case "diagonal": body = <>{bg}<polygon points="0,60 90,0 90,60" fill={b} /></>; break;
    case "canton": body = <>{bg}<rect width={42} height={30} fill={b} /></>; ex = 21; ey = 15; break;
    case "border": body = <>{bg}<rect x={8} y={8} width={74} height={44} fill={b} /></>; break;
    default: body = <>{bg}<rect y={30} width={90} height={30} fill={c} /><polygon points="0,0 40,30 0,60" fill={b} /></>; ex = 14;
  }
  return <svg width={width} height={width * 2 / 3} viewBox="0 0 90 60" className="rounded-sm shadow">{body}<Emblem kind={flag.emblem} x={ex} y={ey} color={c} /></svg>;
}

export function CoatOfArms({ flag, animal, size = 90 }: { flag: FlagDesign; animal: string; size?: number }) {
  const [a, b, c] = flag.colors;
  return (<svg width={size} height={size * 1.2} viewBox="0 0 100 120">
    <path d="M10 10H90V60Q88 95 50 112Q12 95 10 60Z" fill={a} stroke="#d4af55" strokeWidth={4} />
    <path d="M10 10L90 80V60V10Z" fill={b} opacity={0.85} />
    <Emblem kind={flag.emblem === "none" ? "star" : flag.emblem} x={50} y={35} color={c} />
    <text x={50} y={78} textAnchor="middle" fontSize={11} fill="#fff" stroke="#000" strokeWidth={2.5} paintOrder="stroke">{animal}</text>
  </svg>);
}