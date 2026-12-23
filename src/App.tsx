import { useEffect, useState } from "react";
import Home from "./screens/Home";
import RoomScreen from "./screens/RoomScreen";
import GameList from "./GameList";
import MuteButton from "./MuteButton";

function currentRoomCode(): string | null {
  const m = location.pathname.match(/^\/r\/([A-Za-z0-9]{4})\/?$/);
  return m ? m[1].toUpperCase() : null;
}

export function navigate(path: string) {
  history.pushState(null, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export default function App() {
  const [code, setCode] = useState(currentRoomCode);
  useEffect(() => {
    const onPop = () => setCode(currentRoomCode());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  return (
    <>
      <GameList />
      <MuteButton />
      {code ? <RoomScreen key={code} code={code} /> : <Home />}
    </>
  );
}
