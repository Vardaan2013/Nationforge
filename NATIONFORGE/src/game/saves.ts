import type { Game } from "./types";

export interface SaveMeta { id: string; name: string; updated: number; month: number; }
const INDEX = "nationforge.index", KEY = (id: string) => `nationforge.save.${id}`;

export function listSaves(): SaveMeta[] {
  try {
    const a = JSON.parse(localStorage.getItem(INDEX) || "[]");
    return Array.isArray(a) ? a.sort((x, y) => y.updated - x.updated) : [];
  } catch { return []; }
}
const writeIndex = (a: SaveMeta[]) => localStorage.setItem(INDEX, JSON.stringify(a));

export function saveGame(g: Game): string | null {
  try {
    const data = { ...g, updated: Date.now() };
    localStorage.setItem(KEY(g.id), JSON.stringify(data));
    writeIndex([{ id: g.id, name: g.saveName, updated: data.updated, month: g.month }, ...listSaves().filter(s => s.id !== g.id)]);
    return null;
  } catch { return "Save failed: browser storage is full or blocked. Export your game as JSON."; }
}
export function validate(x: unknown): x is Game {
  const g = x as Game;
  return !!g && g.version === 1 && typeof g.id === "string" && !!g.params?.seed && !!g.identity?.name && !!g.econ?.sectors
    && !!g.resources?.oil && Array.isArray(g.regions) && Array.isArray(g.history) && !!g.politics?.parties && !!g.defence;
}
export function loadGame(id: string): Game | null {
  try { const g = JSON.parse(localStorage.getItem(KEY(id)) || "null"); return validate(g) ? g : null; } catch { return null; }
}
export function deleteSave(id: string) {
  localStorage.removeItem(KEY(id)); writeIndex(listSaves().filter(s => s.id !== id));
}
export function renameSave(id: string, name: string) {
  const g = loadGame(id); if (g) saveGame({ ...g, saveName: name });
}
export function exportSave(g: Game) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(g)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url; a.download = `${g.saveName.replace(/\W+/g, "_")}.nationforge.json`; a.click();
  URL.revokeObjectURL(url);
}
export async function importSave(file: File): Promise<string> {
  try {
    const g = JSON.parse(await file.text());
    if (!validate(g)) return "That file is not a valid NATIONFORGE save.";
    if (listSaves().some(s => s.id === g.id)) g.id = `${g.id}-${Date.now().toString(36)}`;
    return saveGame(g) ?? `Imported ${g.saveName}.`;
  } catch { return "Could not read that file."; }
}