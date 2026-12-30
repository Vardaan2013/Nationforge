import { useState } from "react";
import { MotionConfig } from "framer-motion";
import Menu from "./screens/Menu";
import NewGame from "./screens/NewGame";
import GameScreen from "./screens/Game";
import { loadSettings, type Settings } from "./store";
import type { Game } from "./game/types";
import { saveGame } from "./game/saves";

export default function App() {
  const [screen, setScreen] = useState<"menu"|"new"|"game">("menu");
  const [game, setGame] = useState<Game | null>(null);
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [error, setError] = useState("");
  const play = (g: Game) => { setGame(g); setScreen("game"); };
  const change = (s: Settings) => {
    setSettings(s);
    try { localStorage.setItem("nationforge.settings", JSON.stringify(s)); } catch { setError("Settings could not be stored."); }
  };
  return (<MotionConfig reducedMotion={settings.animations ? "never" : "always"}>
    {error && <div className="bg-rose-900 p-2 text-center text-sm">{error}</div>}
    {screen === "menu" && <Menu settings={settings} onSettings={change} onNew={() => setScreen("new")} onLoad={play} />}
    {screen === "new" && <NewGame onBack={() => setScreen("menu")} onStart={g => { setError(saveGame(g) ?? ""); play(g); }} />}
    {screen === "game" && game && <GameScreen key={game.id} initial={game} settings={settings} onExit={() => setScreen("menu")} />}
  </MotionConfig>);
}