import { useRef, useState } from "react";
import type { RoomProps } from "./RoomScreen";
import { CloseEarly, PlayerChip } from "./common";

type Local = "ready" | "running" | "done";

export default function TimingPlay({ state, me, send }: RoomProps) {
  const game = state.game!;
  const target = game.targetSec ?? 0;
  const isPlayer = game.participants.includes(me);
  const alreadyRecorded = Boolean(game.records[me]);
  const [local, setLocal] = useState<Local>(alreadyRecorded ? "done" : "ready");
  const startRef = useRef(0);

  const recorded = game.participants.filter((id) => game.records[id]).length;
  const total = game.participants.length;

  // The timer runs on this phone only, so network delay never affects the time.
  const onTap = (e: React.PointerEvent) => {
    e.preventDefault();
    if (local === "ready") {
      startRef.current = performance.now();
      setLocal("running");
      navigator.vibrate?.(30);
    } else if (local === "running") {
      const elapsedMs = performance.now() - startRef.current;
      setLocal("done");
      navigator.vibrate?.(60);
      send({ type: "timingSubmit", elapsedMs });
    }
  };

  if (isPlayer && local !== "done") {
    return (
      <div className={`tap-zone ${local}`} onPointerDown={onTap} onContextMenu={(e) => e.preventDefault()}>
        <div className="tap-target">
          目標 <strong>{target}</strong> 秒
        </div>
        <div className="tap-instruction">
          {local === "ready" ? (
            <>
              画面のどこかを
              <br />
              タップしてスタート
            </>
          ) : (
            <>
              計測中…
              <br />
              ぴったりだと思ったら
              <br />
              タップ！
            </>
          )}
        </div>
        {local === "running" && <div className="pulse" />}
      </div>
    );
  }

  return (
    <main className="page center waiting">
      <div className="tap-target small">
        目標 <strong>{target}</strong> 秒
      </div>
      <h2>{isPlayer ? "記録しました！" : "見学中"}</h2>
      <p>
        みんなの記録を待っています（{recorded}/{total}）
      </p>
      <div className="chips">
        {game.participants.map((id) => {
          const p = state.players.find((x) => x.id === id);
          return p ? <PlayerChip key={id} player={p} me={me} note={game.records[id] ? "記録済み" : "計測中"} /> : null;
        })}
      </div>
      <CloseEarly state={state} me={me} ask="まだの人がいても締め切りますか？未記録の人は最下位になります。" yes="締め切る" onConfirm={() => send({ type: "closeRound" })}>
        待たずに締め切る（未記録の人は最下位）
      </CloseEarly>
    </main>
  );
}
