import { useEffect, useState } from "react";
import Home from "./screens/Home";
import RoomScreen from "./screens/RoomScreen";
import MuteButton from "./MuteButton";
import TopBar from "./TopBar";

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
      <MuteButton />
      {code ? (
        <RoomScreen key={code} code={code} />
      ) : (
        <>
          <TopBar room={null} />
          <Home />
        </>
      )}
    </>
  );
}
