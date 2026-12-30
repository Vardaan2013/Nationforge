import { createContext, useContext } from "react";
import type { Game } from "./game/types";

export interface Settings { autosave: boolean; animations: boolean; speed: number; }
export interface Store {
  game: Game;
  /** Run a mutation on a copy of the state; a returned string is shown to the player. */
  act: (fn: (g: Game) => string | void) => void;
}
export const Ctx = createContext<Store | null>(null);
export const useGame = () => useContext(Ctx)!;

export function loadSettings(): Settings {
  const d = { autosave: true, animations: true, speed: 900 };
  try { return { ...d, ...JSON.parse(localStorage.getItem("nationforge.settings") || "{}") }; } catch { return d; }
}