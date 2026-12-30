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
import "./ladder.css";
import "./rhythm.css";
import "./paint.css";
import "./talk.css";
import "./defuse.css";
import { installButtonSounds } from "./sound";
import { installZoomGuard } from "./zoom";

installButtonSounds();

// Going back closes the ゲーム一覧 panel, and the page under it must stay where it is.
history.scrollRestoration = "manual";

installZoomGuard(window);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
