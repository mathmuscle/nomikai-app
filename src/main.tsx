import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import "./browse.css";
import "./shinken.css";
import "./table.css";
import "./mahjong.css";
import "./katakana.css";
import "./hitokoto.css";
import "./kioku.css";
import "./rhythm.css";
import "./talk.css";
import { installButtonSounds } from "./sound";

installButtonSounds();

// Going back closes the ゲーム一覧 panel, and the page under it must stay where it is.
history.scrollRestoration = "manual";

// iOS Safari ignores user-scalable=no, so pinches are also stopped here (see touch-action in styles.css).
for (const type of ["gesturestart", "gesturechange"]) {
  document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
