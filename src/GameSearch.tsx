import { useRef, useState } from "react";
import type { GameInfo } from "./games";
import { ALL_TAGS, tagsOf, type Tag } from "./tags";

/** The search box, with all the tags one tap away for people who don't want to type. */
export function GameSearch({ query, onQuery }: { query: string; onQuery: (q: string) => void }) {
  const [tagsOpen, setTagsOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="search">
      <form
        className="search-box"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          // The results are already on screen: only put the keyboard away.
          input.current?.blur();
        }}
      >
        <input
          ref={input}
          // Keep the raw text: rewriting it mid-IME-composition makes letters repeat. searchGames() normalizes it.
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="ゲーム名・タグで検索"
          aria-label="ゲームを検索"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          maxLength={40}
        />
        {query ? (
          <button type="button" className="search-side" onClick={() => onQuery("")}>
            消す
          </button>
        ) : (
          <button type="button" className="search-side" aria-expanded={tagsOpen} onClick={() => setTagsOpen(!tagsOpen)}>
            {tagsOpen ? "閉じる" : "#タグ"}
          </button>
        )}
      </form>
      {tagsOpen && !query && (
        <div className="hashtags">
          {ALL_TAGS.map((t) => (
            <TagButton
              key={t}
              tag={t}
              onTag={(q) => {
                setTagsOpen(false);
                onQuery(q);
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function TagButton({ tag, onTag }: { tag: Tag; onTag: (query: string) => void }) {
  return (
    <button type="button" className="hashtag" onClick={() => onTag(`#${tag}`)}>
      #{tag}
    </button>
  );
}

/** The tags of one game, hidden until asked for. Tapping one lists the games that share it. */
export function GameTags({ game, onTag }: { game: GameInfo; onTag: (query: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="hashtags of-game">
      <button type="button" className="tags-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "タグを隠す" : "#タグを見る"}
      </button>
      {open && tagsOf(game).map((t) => <TagButton key={t} tag={t} onTag={onTag} />)}
    </div>
  );
}
