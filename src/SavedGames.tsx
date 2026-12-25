import { useState, type ReactNode } from "react";
import { GAMES, type GameInfo } from "./games";
import { addFolder, FOLDER_NAME_MAX, FOLDERS_MAX, isSaved, nameProblem, quickSave, removeFolder, renameFolder, showSaveCode, toggleGame, type Folder } from "../shared/saved";
import { canStore, joinBackup, newFolderId, updateSaved, useBackupCode, useBackupFailed, useSaved } from "./savedStore";

/** Saved games that still exist: one may have been taken out of the app since. */
const gamesIn = (f: Folder) => f.games.flatMap((id) => GAMES.find((g) => g.id === id && g.available) ?? []);

/** The bookmark on a game. The first tap saves; on a saved game it opens the folders, so nothing is lost by a stray tap. */
export function SaveButton({ game, open, onOpen }: { game: GameInfo; open: boolean; onOpen: (open: boolean) => void }) {
  const on = isSaved(useSaved(), game.id);
  return (
    <button
      type="button"
      className={`save-btn ${on ? "on" : ""}`}
      aria-expanded={open}
      aria-label={on ? `「${game.name}」の保存先を変える` : `「${game.name}」を保存する`}
      onClick={() => {
        if (!on) updateSaved((s) => quickSave(s, game.id, newFolderId()));
        onOpen(on ? !open : true);
      }}
    >
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
        <path d="M6 3h12v18l-6-5-6 5z" fill={on ? "var(--coral)" : "none"} stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" />
      </svg>
      <span>{on ? "保存済" : "保存"}</span>
    </button>
  );
}

/** Which folders a game is in. One game can be in several. */
export function FolderPicker({ game }: { game: GameInfo }) {
  const saved = useSaved();
  const [adding, setAdding] = useState(false);
  return (
    <div className="folder-picker">
      <p>{isSaved(saved, game.id) ? "保存先（いくつでも選べます）" : "保存を外しました。フォルダを押すとまた保存します"}</p>
      <div className="moods">
        {saved.folders.map((f) => {
          const on = f.games.includes(game.id);
          return (
            <button key={f.id} type="button" className={`pill ${on ? "active" : ""}`} aria-pressed={on} onClick={() => updateSaved((s) => toggleGame(s, f.id, game.id))}>
              {on ? "✓ " : ""}
              {f.name}
            </button>
          );
        })}
        {!adding && saved.folders.length < FOLDERS_MAX && (
          <button type="button" className="pill add" onClick={() => setAdding(true)}>
            ＋ 新しいフォルダ
          </button>
        )}
      </div>
      {adding && (
        <NameForm
          button="作って保存"
          onCancel={() => setAdding(false)}
          onName={(name) => {
            updateSaved((s) => addFolder(s, newFolderId(), name, game.id));
            setAdding(false);
          }}
        />
      )}
      {!canStore() && <p className="error-text">このスマホでは保存できません。プライベートモードを切って開いてください。</p>}
    </div>
  );
}

function NameForm(props: { button: string; initial?: string; self?: string; onName: (name: string) => void; onCancel: () => void }) {
  const { button, initial = "", self, onName, onCancel } = props;
  const saved = useSaved();
  // Raw text, as rewriting it mid-IME-composition makes letters repeat.
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="folder-form"
      onSubmit={(e) => {
        e.preventDefault();
        const problem = nameProblem(saved, name, self);
        if (problem) setError(problem);
        else onName(name);
      }}
    >
      <input
        autoFocus
        value={name}
        onChange={(e) => {
          setName(e.target.value);
          setError(null);
        }}
        placeholder="例：忘年会、2人用"
        aria-label="フォルダの名前"
        maxLength={FOLDER_NAME_MAX}
        autoComplete="off"
        enterKeyHint="done"
      />
      <button type="submit" className="btn small mint">
        {button}
      </button>
      <button type="button" className="btn small" onClick={onCancel}>
        やめる
      </button>
      {error && <p className="error-text">{error}</p>}
    </form>
  );
}

/** How many different games are saved, for the tab and the top page. */
export function useSavedCount(): number {
  return useSavedIds().size;
}

/** The games saved in any folder. */
export function useSavedIds(): Set<string> {
  return new Set(useSaved().folders.flatMap((f) => gamesIn(f).map((g) => g.id)));
}

/** The saved games, folder by folder. `card` draws one game; `place` tells copies in different folders apart. */
export function SavedView({ card }: { card: (game: GameInfo, index: number, place: string) => ReactNode }) {
  const saved = useSaved();
  const [chosen, setChosen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const only = saved.folders.find((f) => f.id === chosen);
  return (
    <>
      <div className="moods">
        {saved.folders.length > 1 && (
          <button className={`pill ${only ? "" : "active"}`} onClick={() => setChosen(null)}>
            すべて
          </button>
        )}
        {saved.folders.length > 1 &&
          saved.folders.map((f) => (
            <button key={f.id} className={`pill ${only === f ? "active" : ""}`} onClick={() => setChosen(only === f ? null : f.id)}>
              {f.name}（{gamesIn(f).length}）
            </button>
          ))}
        {!adding && saved.folders.length < FOLDERS_MAX && (
          <button className="pill add" onClick={() => setAdding(true)}>
            ＋ 新しいフォルダ
          </button>
        )}
      </div>
      {adding && (
        <NameForm
          button="作る"
          onCancel={() => setAdding(false)}
          onName={(name) => {
            updateSaved((s) => addFolder(s, newFolderId(), name));
            setAdding(false);
            setChosen(null);
          }}
        />
      )}
      {(only ? [only] : saved.folders).map((f) => (
        <FolderSection key={f.id} folder={f}>
          {gamesIn(f).map((g, i) => card(g, i, f.id))}
        </FolderSection>
      ))}
      <Backup />
    </>
  );
}

function FolderSection({ folder, children }: { folder: Folder; children: ReactNode[] }) {
  const [mode, setMode] = useState<"edit" | "delete" | null>(null);
  return (
    <section className="folder">
      <div className="folder-head">
        <h3>
          {folder.name}（{children.length}）
        </h3>
        <button className="btn small" aria-expanded={mode !== null} onClick={() => setMode(mode ? null : "edit")}>
          {mode ? "閉じる" : "編集"}
        </button>
      </div>
      {mode === "edit" && (
        <div className="folder-edit">
          <NameForm
            button="名前を変える"
            initial={folder.name}
            self={folder.id}
            onCancel={() => setMode(null)}
            onName={(name) => {
              updateSaved((s) => renameFolder(s, folder.id, name));
              setMode(null);
            }}
          />
          <button className="btn small danger" onClick={() => setMode("delete")}>
            フォルダを削除
          </button>
        </div>
      )}
      {mode === "delete" && (
        <div className="folder-edit">
          <p>「{folder.name}」を削除しますか？ 中の保存も消えます（ゲーム自体は消えません）。</p>
          <div className="moods">
            <button className="btn small danger" onClick={() => updateSaved((s) => removeFolder(s, folder.id))}>
              削除する
            </button>
            <button className="btn small" onClick={() => setMode(null)}>
              やめる
            </button>
          </div>
        </div>
      )}
      {children.length ? children : <p className="folder-empty">まだ空です。「すべてのゲーム」で、ゲームの右にある「保存」を押すと入ります。</p>}
    </section>
  );
}

/** The list is backed up by itself. The code is for a new phone, or when even the browser's data was cleared. */
function Backup() {
  const code = useBackupCode();
  const failed = useBackupFailed();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <section className="folder backup">
      <div className="folder-head">
        <h3>引き継ぎコード</h3>
        <button className="btn small" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "閉じる" : "開く"}
        </button>
      </div>
      <p className="hint">
        {failed
          ? "いまは通信できていません。つながったら、保存した内容を自動でサーバーにも残します。"
          : "保存した内容はサーバーにも残ります。機種変更や別のスマホで使うときは、引き継ぎコードを使ってください。"}
      </p>
      {open && (
        <div className="folder-edit">
          {code ? (
            <>
              <p>このスマホのコード（スクリーンショットなどで残しておくと安心です）</p>
              <strong className="save-code">{showSaveCode(code)}</strong>
              <button
                className="btn small mint"
                onClick={() => {
                  navigator.clipboard?.writeText(showSaveCode(code)).then(
                    () => setCopied(true),
                    () => {},
                  );
                }}
              >
                {copied ? "コピーしました" : "コピー"}
              </button>
              <p className="hint">コードを知っている人は、この保存を見たり変えたりできます。</p>
            </>
          ) : (
            <p>ゲームを1つ保存すると、ここにコードが出ます。</p>
          )}
          <form
            className="folder-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              setBusy(true);
              const problem = await joinBackup(text);
              setBusy(false);
              setMessage(problem ? { ok: false, text: problem } : { ok: true, text: "引き継ぎました。このスマホの保存も一緒になっています。" });
              if (!problem) setText("");
            }}
          >
            <input
              // Raw text, as rewriting it mid-IME-composition makes letters repeat. joinBackup() normalizes it.
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setMessage(null);
              }}
              placeholder="別のスマホのコード"
              aria-label="別のスマホの引き継ぎコード"
              maxLength={20}
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect="off"
            />
            <button type="submit" className="btn small" disabled={busy}>
              {busy ? "確認中…" : "このコードで引き継ぐ"}
            </button>
            {message && <p className={message.ok ? "" : "error-text"}>{message.text}</p>}
          </form>
        </div>
      )}
    </section>
  );
}
