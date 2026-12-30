// ハッシュタグ and search for the game-selection screen and ゲーム一覧.
// When a game is added, give it an entry in TAGS here (shared/tags.test.ts fails without one).

import { bestOf, catchOf, GAMES, type GameInfo } from "./games";

/** Every tag with how it is read, in the order shown. The reading lets people find it before turning it into kanji. */
export const TAG_YOMI = {
  定番: "ていばん",
  笑える: "わらえる",
  トーク: "とーく はなす かいわ",
  心理戦: "しんりせん",
  だまし合い: "だましあい うそ",
  ドキドキ: "どきどき",
  運だめし: "うんだめし",
  頭脳戦: "ずのうせん あたまをつかう",
  クイズ: "くいず もんだい",
  早押し: "はやおし",
  反射神経: "はんしゃしんけい",
  記憶力: "きおくりょく",
  リズム: "りずむ おんがく 音楽 音ゲー",
  言葉遊び: "ことばあそび",
  しりとり: "しりとり",
  数字: "すうじ",
  お絵かき: "おえかき",
  体を動かす: "からだをうごかす うんどう",
  ジャンケン: "じゃんけん",
  トランプ: "とらんぷ かーど",
  サイコロ: "さいころ",
  協力: "きょうりょく",
  投票: "とうひょう",
  罰ゲーム: "ばつげーむ",
  人を決める: "ひとをきめる しめい じゅんばん",
  すぐ終わる: "すぐおわる みじかい",
  じっくり: "じっくり ながい",
  "2人OK": "ふたりおっけー",
  大人数OK: "おおにんずうおっけー",
  チーム戦: "ちーむせん",
} as const;
export type Tag = keyof typeof TAG_YOMI;

/** [tags, other words people may search by: readings of kanji and other names of the game]. */
const TAGS: Record<string, [tags: Tag[], words: string]> = {
  timing: [["定番", "数字", "反射神経"], "じかんぴったりげーむ ストップウォッチ タイマー"],
  shiritori: [["お絵かき", "しりとり", "笑える"], "えしりとり"],
  wordwolf: [["定番", "トーク", "心理戦", "だまし合い", "投票"], "人狼 じんろう"],
  ngword: [["定番", "トーク", "心理戦", "言葉遊び"], "エヌジーワード 禁句"],
  number: [["トーク", "数字", "協力", "心理戦"], "かちかんなんばー ito イト"],
  survey: [["トーク", "投票", "笑える"], "とくめいあんけーと"],
  quiz: [["定番", "クイズ", "早押し", "頭脳戦"], "はやおしくいず"],
  kokon: [["定番", "言葉遊び", "ドキドキ"], "ここんとうざい やまのてせんげーむ"],
  gesture: [["体を動かす", "笑える", "協力"], "じぇすちゃーあて"],
  katakana: [["言葉遊び", "笑える", "トーク"], "かたかなきんしせつめい 外来語 がいらいご 横文字 よこもじ"],
  hitokoto: [["笑える", "トーク", "心理戦"], "ひとことえんぎあて えんぎ 演劇 感情 ものまね セリフ"],
  dotchi: [["トーク", "心理戦"], "あのひとはどっち 話題 わだい 会話 自己紹介 にたく 2択 質問"],
  dareno: [["トーク", "笑える", "心理戦"], "これだれのはなし 話題 わだい 会話 自己紹介 エピソード"],
  bomb: [["ドキドキ", "運だめし"], "どきどきばくだん 黒ひげ"],
  match: [["トーク", "協力", "定番"], "いしんでんしん"],
  mash: [["反射神経", "体を動かす"], "れんだばとる"],
  yubi: [["定番", "数字", "体を動かす"], "ゆびすま いっせーのーせ"],
  hilo: [["運だめし", "数字", "ドキドキ"], "はいあんどろー はいろー"],
  kuji: [["運だめし", "人を決める"], "くじびき あみだ"],
  janken: [["ジャンケン", "定番", "運だめし", "人を決める"], "じゃんけんたいかい"],
  poker: [["心理戦", "数字", "ドキドキ"], "いんでぃあんぽーかー"],
  chicken: [["ドキドキ", "心理戦", "数字"], "ちきんれーす"],
  pittari: [["協力", "数字", "頭脳戦"], "ぴったりごうけい"],
  warai: [["笑える"], "わらったらまけ にらめっこ 音読"],
  stealth: [["心理戦", "数字"], "すてるすすうじ"],
  chinchiro: [["サイコロ", "運だめし", "定番", "ドキドキ"], "ちんちろりん 賭け"],
  king: [["定番", "罰ゲーム", "笑える", "人を決める"], "おうさまげーむ 命令"],
  relay: [["ドキドキ", "言葉遊び"], "じげんばくだんりれー"],
  nyokki: [["定番", "数字", "体を動かす", "心理戦"], "たけのこにょっき"],
  banana: [["定番", "言葉遊び"], "まじかるばなな 連想 れんそう"],
  unubore: [["トーク", "投票", "笑える"], "じこひょうからんきんぐ うぬぼれ"],
  approx: [["クイズ", "数字"], "だいたいあてくいず"],
  tilt: [["体を動かす", "ドキドキ"], "かたむけばらんす ボール"],
  stroop: [["反射神経", "早押し", "頭脳戦"], "いろだまし カラー"],
  numtouch: [["反射神経", "数字"], "すうじたっち"],
  kieta: [["記憶力", "早押し", "頭脳戦"], "きえたのはどれ なくなった 絵 短期記憶 たんききおく"],
  ladder: [["言葉遊び", "頭脳戦", "協力"], "いちもじちぇんじ ひともじ ワードラダー わーどらだー 言葉のはしご ことばのはしご ひらがな"],
  paint: [["反射神経", "ドキドキ", "協力"], "ぬりあいばとる 陣取り じんとり 陣地 色 いろ ペンキ"],
  hikari: [["記憶力", "ドキドキ"], "ひかったじゅんたっち 色 いろ サイモン 短期記憶 たんききおく"],
  clap: [["リズム", "ドキドキ", "反射神経"], "てびょうしりれー 拍手 はくしゅ"],
  echo: [["リズム", "記憶力", "笑える"], "まねっこりずむ 真似 まね"],
  stack: [["ドキドキ", "反射神経"], "すまほつみき ジェンガ"],
  slot: [["運だめし", "反射神経"], "すろっとしょうぶ パチスロ"],
  daruma: [["反射神経", "ドキドキ"], "だるまさんがころんだ"],
  ato: [["ジャンケン", "反射神経", "早押し", "頭脳戦"], "あとだしじゃんけん"],
  memory: [["トランプ", "記憶力", "定番"], "みんなでしんけいすいじゃく"],
  bingo: [["運だめし", "数字", "定番"], "びんご"],
  maru: [["クイズ", "ドキドキ"], "まるばつさばいばる マルバツ"],
  sugo: [["サイコロ", "罰ゲーム", "運だめし", "笑える"], "ばつげーむすごろく"],
  umigame: [["サイコロ", "頭脳戦"], "うみがめのしま ボードゲーム"],
  defuse: [["協力", "数字", "頭脳戦", "ドキドキ"], "ばくだんかいじょ 謎解き"],
  hoi: [["心理戦", "反射神経", "定番"], "いっせいあっちむいてほい"],
  baba: [["トランプ", "定番", "心理戦"], "ばばぬき ジョーカー"],
  nana: [["トランプ", "定番", "頭脳戦"], "しちならべ"],
  doubt: [["トランプ", "だまし合い", "心理戦", "定番"], "だうと"],
  daifugo: [["トランプ", "定番", "頭脳戦"], "だいふごう だいひんみん 大貧民"],
  roulette: [["人を決める", "運だめし"], "るーれっとしめい"],
  gocha: [["言葉遊び", "早押し", "頭脳戦", "クイズ"], "ばらばらもじならべ 並べ替え ならべかえ アナグラム"],
  moji2: [["言葉遊び", "ドキドキ"], "あたまにもじりれー"],
  taku2: [["クイズ", "ドキドキ"], "かちのこりにたく 二択"],
  limit: [["しりとり", "言葉遊び", "ドキドキ"], "もじすうしばりしりとり"],
  ghost: [["早押し", "反射神経", "頭脳戦"], "おばけのなかまはずれ"],
  kakehoi: [["心理戦", "ドキドキ"], "どぼんあっちむいてほい"],
  kakejan: [["ジャンケン", "心理戦", "頭脳戦"], "てふだじゃんけん"],
  mahjong: [["頭脳戦", "心理戦", "運だめし"], "みにまーじゃん 麻雀 マージャン ドンジャラ ポンジャン ペア チーム"],
  traitor: [["だまし合い", "協力", "心理戦", "投票", "トーク"], "うらぎりものはだれだ 人狼 じんろう"],
};

/** The hand-given tags, then those that follow from the length, the group size and the teams. */
export function tagsOf(game: GameInfo): Tag[] {
  const [from, to] = bestOf(game.id);
  const tags = [...(TAGS[game.id]?.[0] ?? [])];
  if (game.maxMinutes <= 3) tags.push("すぐ終わる");
  if (game.maxMinutes >= 15) tags.push("じっくり");
  if (game.minPlayers <= 2 && from <= 2) tags.push("2人OK");
  if (to >= 10) tags.push("大人数OK");
  if (game.team) tags.push("チーム戦");
  return tags;
}

export function hasOwnTags(id: string): boolean {
  return (TAGS[id]?.[0].length ?? 0) > 0;
}

/** Makes ABC/ａｂｃ, ジャンケン/じゃんけん and あっち向いて！/あっち向いて the same. */
export function fold(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/[^\p{L}\p{N}○]/gu, "")
    .replace(/ー/g, "");
}

const LISTED = GAMES.filter((g) => g.available);

/** Tags that at least one game has. */
export const ALL_TAGS = (Object.keys(TAG_YOMI) as Tag[]).filter((t) => LISTED.some((g) => tagsOf(g).includes(t)));

interface Entry {
  game: GameInfo;
  names: string[];
  words: string[];
  tags: string[];
  description: string;
}
const INDEX: Entry[] = LISTED.map((game) => ({
  game,
  names: [fold(game.name)],
  words: (TAGS[game.id]?.[1] ?? "").split(" ").map(fold).filter(Boolean),
  tags: tagsOf(game).flatMap((t) => [t, ...TAG_YOMI[t].split(" ")]).map(fold),
  description: fold(`${catchOf(game.id)} ${game.description}`),
}));

/** How well one word matches a game: smaller is better, null when it doesn't. */
function score(e: Entry, word: string, tagOnly: boolean): number | null {
  if (tagOnly) return e.tags.some((t) => t.startsWith(word)) ? 0 : null;
  if (e.names.some((n) => n.startsWith(word))) return 0;
  if (e.words.some((n) => n.startsWith(word))) return 1;
  if ([...e.names, ...e.words].some((n) => n.includes(word))) return 2;
  if (e.tags.some((t) => t.startsWith(word))) return 3;
  // One letter is in nearly every description.
  if (word.length >= 2 && (e.tags.some((t) => t.includes(word)) || e.description.includes(word))) return 4;
  return null;
}

/**
 * Games matching every word, best match first. A word starting with # looks at the tags only.
 * null when there is nothing to search for yet.
 */
export function searchGames(query: string): GameInfo[] | null {
  const words = query
    .normalize("NFKC")
    // "#トランプ#定番" is two tags.
    .replace(/#/g, " #")
    // While a Japanese keyboard is still turning letters into kana ("ばb"), leave the letters out.
    .replace(/([ぁ-ヿ一-鿿])[a-z]{1,2}$/i, "$1")
    .split(/\s+/)
    .map((w) => ({ word: fold(w), tagOnly: w.startsWith("#") }))
    .filter((w) => w.word);
  if (!words.length) return null;
  const found = INDEX.map((e) => {
    const scores = words.map((w) => score(e, w.word, w.tagOnly));
    return { game: e.game, total: scores.includes(null) ? null : scores.reduce<number>((a, b) => a + b!, 0) };
  })
    .filter((x): x is { game: GameInfo; total: number } => x.total !== null)
    .sort((a, b) => a.total - b.total)
    .map((x) => x.game);
  // "b" on the way to "ば": not a search that failed, only one that hasn't started.
  return !found.length && /^[a-z]{1,2}$/i.test(query.normalize("NFKC").trim()) ? null : found;
}
