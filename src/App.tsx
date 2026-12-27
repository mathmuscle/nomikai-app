import { useEffect, useState } from "react";
import Home from "./screens/Home";
import RoomScreen from "./screens/RoomScreen";
import SoloScreen, { SOLO_PATH } from "./screens/SoloScreen";
import MuteButton from "./MuteButton";

function currentRoomCode(): string | null {
  const m = location.pathname.match(/^\/r\/([A-Za-z0-9]{4})\/?$/);
  return m ? m[1].toUpperCase() : null;
}

const isSolo = () => location.pathname.replace(/\/$/, "") === SOLO_PATH;

export function navigate(path: string, state: { rejoin: string } | null = null) {
  history.pushState(state, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export default function App() {
  const [code, setCode] = useState(currentRoomCode);
  const [solo, setSolo] = useState(isSolo);
  useEffect(() => {
    const onPop = () => {
      setCode(currentRoomCode());
      setSolo(isSolo());
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  return (
    <>
      <MuteButton />
      {code ? (
        <RoomScreen key={code} code={code} />
      ) : solo ? (
        <SoloScreen />
      ) : (
        <Home />
      )}
    </>
  );
}
