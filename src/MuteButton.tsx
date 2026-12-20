import { useEffect, useState } from "react";
import { isMuted, onMutedChange, setMuted } from "./sound";

/** Sound on/off, fixed at the top right of every screen. */
export default function MuteButton() {
  const [muted, setState] = useState(isMuted);
  const [note, setNote] = useState(false);
  useEffect(() => onMutedChange(setState), []);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(false), 3500);
    return () => clearTimeout(t);
  }, [note]);

  return (
    <>
      <button
        className={`mute-btn ${muted ? "off" : "on"}`}
        aria-label={muted ? "音をオンにする" : "音をオフにする"}
        aria-pressed={!muted}
        onClick={() => {
          setMuted(!muted);
          setNote(muted); // show the silent-switch note when turning sound on
        }}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
          {muted ? (
            <path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          ) : (
            <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          )}
        </svg>
        <span>{muted ? "OFF" : "ON"}</span>
      </button>
      {note && <div className="mute-note">iPhoneはマナーモード中だと音が鳴りません</div>}
    </>
  );
}
