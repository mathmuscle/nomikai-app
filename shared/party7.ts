// Logic for 5×5ビンゴ, ○×サバイバル, 目つぶりお絵かき, 罰ゲームすごろく and 爆弾解除.

import type { BingoState, DefuseBomb, DefuseState, MaruState, MetsuState, SugoState, Team } from "./types";

type Rand = () => number;

export function shuffle<T>(items: readonly T[], rand: Rand): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------------- 5×5ビンゴ ----------------

export const BINGO_MIN = 2;
export const BINGO_MAX_NUMBER = 50;
export const BINGO_LEAD_MS = 3_000;
/** With nobody holding the number, phones move on after this long. */
export const BINGO_EMPTY_MS = 2_000;
/** Anyone can skip players who haven't marked after this long. */
export const BINGO_SKIP_MS = 15_000;

const LINES: number[][] = [
  ...[0, 1, 2, 3, 4].map((r) => [0, 1, 2, 3, 4].map((c) => r * 5 + c)),
  ...[0, 1, 2, 3, 4].map((c) => [0, 1, 2, 3, 4].map((r) => r * 5 + c)),
  [0, 6, 12, 18, 24],
  [4, 8, 12, 16, 20],
];

/** 0 = the free center. */
export function makeBingoCard(rand: Rand): number[] {
  const nums = shuffle(
    Array.from({ length: BINGO_MAX_NUMBER }, (_, i) => i + 1),
    rand,
  ).slice(0, 24);
  nums.splice(12, 0, 0);
  return nums;
}

export function bingoLines(card: number[], marked: Set<number>): number {
  return LINES.filter((l) => l.every((i) => card[i] === 0 || marked.has(card[i]))).length;
}

/** One cell short of a line. */
export function bingoReach(card: number[], marked: Set<number>): boolean {
  return LINES.some((l) => l.filter((i) => !(card[i] === 0 || marked.has(card[i]))).length === 1);
}

export function startBingo(players: string[], now: number, rand: Rand): BingoState {
  return {
    cards: Object.fromEntries(players.map((id) => [id, makeBingoCard(rand)])),
    order: shuffle(
      Array.from({ length: BINGO_MAX_NUMBER }, (_, i) => i + 1),
      rand,
    ),
    called: 1,
    calledAt: now + BINGO_LEAD_MS,
    marks: Object.fromEntries(players.map((id) => [id, []])),
    bingoAt: {},
  };
}

export function bingoCurrent(b: BingoState): number {
  return b.order[b.called - 1];
}

/** Players who hold the current number but haven't marked it yet. */
export function bingoWaiting(b: BingoState, players: string[]): string[] {
  const n = bingoCurrent(b);
  return players.filter((id) => b.cards[id]?.includes(n) && !b.marks[id]?.includes(n));
}

/** Marks a called number on the player's card; records the call count when they first get a line. */
export function markBingo(b: BingoState, id: string, n: number) {
  if (b.marks[id].includes(n)) return;
  b.marks[id].push(n);
  if (b.bingoAt[id] === undefined && bingoLines(b.cards[id], new Set(b.marks[id])) > 0) b.bingoAt[id] = b.called;
}

export function nextBingo(b: BingoState, now: number) {
  if (b.called < b.order.length) {
    b.called++;
    b.calledAt = now;
  }
}

/** Over once only one player (or nobody) is still without a bingo. */
export function bingoOver(b: BingoState, players: string[]): boolean {
  return players.filter((id) => b.bingoAt[id] === undefined).length <= 1;
}

/** Earliest bingo wins; whoever is left without one (or got it last) loses. */
export function judgeBingo(b: BingoState, players: string[]) {
  const at = (id: string) => b.bingoAt[id] ?? Infinity;
  const vals = players.map(at);
  const best = Math.min(...vals);
  const worst = Math.max(...vals);
  if (best === worst) return { winners: [], losers: [] };
  return { winners: players.filter((id) => at(id) === best), losers: players.filter((id) => at(id) === worst) };
}

// ---------------- ○×サバイバル ----------------

export const MARU_MIN = 2;
export const MARU_MAX_QUESTIONS = 15;
/** Always runs to the end, so people can keep changing sides. */
export const MARU_ANSWER_MS = 10_000;
export const MARU_REVEAL_MS = 5_000;

/** Only statements that are plainly true or false: no 「〜とされることが多い」「〜ことがある」「約〜」 and no known exceptions. */
export const MARU_QUESTIONS: { q: string; a: boolean; note: string }[] = [
  { q: "パンダのしっぽは白い", a: true, note: "黒いイラストが多いけど、本物は白いです" },
  { q: "タコの心臓は3つある", a: true, note: "心臓が3つあります" },
  { q: "富士山は静岡県と山梨県にまたがっている", a: true, note: "2つの県にまたがっています" },
  { q: "ペンギンは北極にもいる", a: false, note: "野生のペンギンは南半球だけ" },
  { q: "カタツムリには歯がある", a: true, note: "歯舌（しぜつ）という細かい歯がたくさんあります" },
  { q: "日本の国会議事堂は大阪にある", a: false, note: "東京都千代田区です" },
  { q: "金星は太陽系で一番熱い惑星", a: true, note: "厚い大気で水星より熱いです" },
  { q: "クジラは魚の仲間", a: false, note: "哺乳類です" },
  { q: "日本で1年のうち一番昼が長い日は夏至", a: true, note: "反対に、一番昼が短い日は冬至です" },
  { q: "コアラはクマの仲間", a: false, note: "有袋類です" },
  { q: "東京スカイツリーは東京タワーより低い", a: false, note: "スカイツリー634m、東京タワー333m" },
  { q: "イルカは眠るとき脳を半分ずつ休ませる", a: true, note: "半球睡眠といいます" },
  { q: "日本で一番大きい湖は琵琶湖", a: true, note: "滋賀県の琵琶湖です" },
  { q: "ダチョウは飛べる", a: false, note: "飛べないけど走るのは速いです" },
  { q: "月は地球の周りを回っている", a: true, note: "約27日で1周します" },
  { q: "カバは皮膚から赤い液を出す", a: true, note: "「血の汗」と呼ばれる、皮膚を守る液です" },
  { q: "サッカーは1チーム12人で試合をする", a: false, note: "11人です" },
  { q: "雷の光と音は同時に届く", a: false, note: "光の方が速いので音が遅れます" },
  { q: "日本の都道府県で一番面積が小さいのは香川県", a: true, note: "香川県です" },
  { q: "蚊は人の血を吸うのはメスだけ", a: true, note: "産卵のためにメスだけが吸います" },
  { q: "オリンピックの五輪の色に緑は入っていない", a: false, note: "青・黄・黒・緑・赤です" },
  { q: "キリンの首の骨の数は人間と同じ7個", a: true, note: "どちらも7個です" },
  { q: "水は100℃で凍る", a: false, note: "1気圧では0℃で凍り、100℃で沸騰します" },
  { q: "将棋の駒で一番多いのは歩", a: true, note: "1人9枚あります" },
  { q: "フラミンゴは生まれたときからピンク色", a: false, note: "ヒナは白っぽい色。エサの色素でピンクになります" },
  { q: "ナマケモノは泳げない", a: false, note: "動きは遅いけど、泳ぎは得意です" },
  { q: "カモノハシは哺乳類なのに卵を産む", a: true, note: "卵からかえった赤ちゃんは母乳で育ちます" },
  { q: "カモノハシのオスは毒を持っている", a: true, note: "後ろ足のけづめから毒を出します" },
  { q: "タツノオトシゴは魚の仲間", a: true, note: "ヨウジウオ科の魚です" },
  { q: "タツノオトシゴは、メスがおなかの袋で卵を守る", a: false, note: "袋を持っているのはオスです" },
  { q: "タラバガニは、生物の分類ではヤドカリの仲間", a: true, note: "名前はカニでも、ヤドカリの仲間です" },
  { q: "イカの血は赤い", a: false, note: "銅を含むので青っぽい色です" },
  { q: "イカの心臓は3つある", a: true, note: "えらに血を送る心臓が2つ余分にあります" },
  { q: "ダンゴムシは昆虫の仲間", a: false, note: "エビやカニに近い甲殻類です" },
  { q: "光るゲンジボタルはオスだけ", a: false, note: "メスも幼虫も光ります" },
  { q: "ラクダのこぶの中には水が入っている", a: false, note: "中身は脂肪です" },
  { q: "ラッコは石を道具として使う", a: true, note: "おなかの上に石を乗せて、貝を打ちつけて割ります" },
  { q: "シマウマのしまの下の地肌は白い", a: false, note: "地肌は黒です" },
  { q: "猫は甘さを感じない", a: true, note: "甘さを感じる遺伝子が働いていません" },
  { q: "犬は肉球に汗をかく", a: true, note: "汗を出す腺が肉球にあります" },
  { q: "犬の大人の歯は人間より少ない", a: false, note: "犬は42本、人間は親知らずを入れて32本です" },
  { q: "ホッキョクグマの毛は、実は透明", a: true, note: "光が散らばって白く見えます" },
  { q: "キーウィはニュージーランドの国鳥", a: true, note: "果物のキウイの名前のもとになった鳥です" },
  { q: "ゾウの妊娠期間は人間より短い", a: false, note: "約22か月。人間の2倍以上です" },
  { q: "バナナは植物としては木ではなく草", a: true, note: "「バナナの木」と呼ぶけれど草です" },
  { q: "イチゴの表面のつぶつぶは種ではなく、1つずつが果実", a: true, note: "赤いところは花の土台がふくらんだものです" },
  { q: "ピーナッツは木の枝になる", a: false, note: "土の中にできる豆の仲間です" },
  { q: "緑茶と紅茶は同じ種類の木の葉から作られる", a: true, note: "どちらもチャノキの葉。違うのは発酵のさせ方です" },
  { q: "テキーラの原料はサボテン", a: false, note: "リュウゼツラン（アガベ）という別の植物です" },
  { q: "ホワイトチョコにはカカオの成分が入っていない", a: false, note: "カカオの油、ココアバターが入っています" },
  { q: "ナタデココはココナッツから作られる", a: true, note: "ココナッツの汁を発酵させて固めたものです" },
  { q: "こんにゃくの原料は海藻", a: false, note: "こんにゃく芋です" },
  { q: "キャビアはチョウザメの卵", a: true, note: "チョウザメの卵の塩漬けです" },
  { q: "たらこはスケトウダラの卵", a: true, note: "塩漬けにしたものがたらこです" },
  { q: "天津飯は中国の天津で生まれた料理", a: false, note: "日本生まれの中華料理です" },
  { q: "ナポリタンはイタリアのナポリで生まれた料理", a: false, note: "日本生まれのスパゲッティです" },
  { q: "台湾ラーメンは名古屋で生まれた料理", a: true, note: "1971年ごろに名古屋の中華料理店が始めました" },
  { q: "パイナップルは木に実る", a: false, note: "草の仲間で、地面の近くに実ります" },
  { q: "カシューナッツは果実の外側にくっついて実る", a: true, note: "カシューアップルの先にぶら下がります" },
  { q: "枝豆と大豆は別の植物", a: false, note: "枝豆は若いうちに収穫した大豆です" },
  { q: "ピーマンとトウガラシは植物としては同じ種", a: true, note: "どちらも同じトウガラシの仲間です" },
  { q: "ワインは蒸留酒", a: false, note: "ブドウを発酵させた醸造酒です" },
  { q: "蒸留したばかりのウイスキーは無色透明", a: true, note: "樽で寝かせるうちに琥珀色になります" },
  { q: "オーストラリアの首都はシドニー", a: false, note: "キャンベラです" },
  { q: "カナダの首都はトロント", a: false, note: "オタワです" },
  { q: "世界で一番広い国はカナダ", a: false, note: "一番はロシア。カナダは2番目です" },
  { q: "世界で一番小さい国はバチカン市国", a: true, note: "東京ディズニーランドより小さい国です" },
  { q: "北海道の次に広い都道府県は岩手県", a: true, note: "2番目が岩手県、3番目が福島県です" },
  { q: "日本で一番長い川は利根川", a: false, note: "一番は信濃川。利根川は2番目です" },
  { q: "日本で2番目に高い山は長野県にある", a: false, note: "山梨県の北岳です" },
  { q: "海に面していない県は8つある", a: true, note: "栃木・群馬・埼玉・山梨・長野・岐阜・滋賀・奈良です" },
  { q: "東京ディズニーランドは東京都にある", a: false, note: "千葉県浦安市です" },
  { q: "琵琶湖から自然に流れ出る川は1本だけ", a: true, note: "瀬田川だけです" },
  { q: "青函トンネルは全長50kmより長い", a: true, note: "53.85kmあります" },
  { q: "通天閣は東京タワーの半分より高い", a: false, note: "通天閣は108m、東京タワーは333mです" },
  { q: "光が1秒で進む距離は、地球7周分より長い", a: true, note: "1秒で約30万km、地球約7周半分です" },
  { q: "太陽の光が地球に届くまで1分もかからない", a: false, note: "約8分19秒かかります" },
  { q: "音は空気中より水中の方が速く伝わる", a: true, note: "水中では1秒に約1500m進みます" },
  { q: "土星の密度は水より小さい", a: true, note: "水に浮くほど軽い星です" },
  { q: "太陽系で一番大きい惑星は木星", a: true, note: "直径は地球の約11倍です" },
  { q: "海王星は太陽を1周するのに100年以上かかる", a: true, note: "約165年かかります" },
  { q: "金星は1日（自転）より1年の方が短い", a: true, note: "自転に約243日、公転に約225日かかります" },
  { q: "火星は地球より大きい", a: false, note: "直径は地球の半分くらいです" },
  { q: "バレーボール（6人制）のコートに入るのは1チーム6人", a: true, note: "前に3人、後ろに3人です" },
  { q: "バスケットボールのコートに入るのは1チーム6人", a: false, note: "5人です" },
  { q: "ボウリングのピンは全部で9本", a: false, note: "10本です" },
  { q: "卓球の1ゲームは21点先取", a: false, note: "今は11点先取です" },
  { q: "バドミントンの羽根（シャトル）は羽が16枚", a: true, note: "16枚の羽根でできています" },
  { q: "ゴルフの1ラウンドは18ホール", a: true, note: "前半9、後半9です" },
  { q: "東海道新幹線は1964年に開業した", a: true, note: "1964年10月1日です" },
  { q: "チェスでは、取った駒を自分の駒として使える", a: false, note: "使えるのは将棋。チェスでは使えません" },
  { q: "チェスは白が先に動かす", a: true, note: "白、黒の順です" },
  { q: "将棋の駒は全部で40枚", a: true, note: "1人20枚ずつです" },
  { q: "花札は12か月分の札でできている", a: true, note: "1か月に4枚ずつ、全部で48枚です" },
  { q: "1円玉はアルミニウムだけでできている", a: true, note: "アルミニウム100%です" },
  { q: "5円玉に描かれている植物は桜", a: false, note: "稲穂です。桜は100円玉" },
  { q: "10円玉に描かれている建物は金閣寺", a: false, note: "平等院鳳凰堂です" },
  { q: "今の硬貨で一番軽いのは5円玉", a: false, note: "1円玉です。ちょうど1グラム" },
  { q: "2024年からの新しい1万円札の顔は渋沢栄一", a: true, note: "千円は北里柴三郎、五千円は津田梅子です" },
  { q: "千円札と1万円札は同じ大きさ", a: false, note: "縦は同じで、横は1万円札が1cm長いです" },
  { q: "「源氏物語」を書いたのは清少納言", a: false, note: "紫式部です" },
  { q: "「富嶽三十六景」の絵は36枚より多い", a: true, note: "人気が出て10枚追加され、46枚あります" },
  { q: "エッフェル塔は万博のために建てられた", a: true, note: "1889年のパリ万博です" },
  { q: "ハロウィンは11月31日", a: false, note: "10月31日です。11月は30日まで" },
  { q: "初代ファミコンは1983年に発売された", a: true, note: "1983年7月15日です" },
  { q: "カップヌードルはチキンラーメンより先に発売された", a: false, note: "チキンラーメンが1958年、カップヌードルが1971年です" },
  { q: "クモは昆虫の仲間", a: false, note: "足は8本。昆虫の足は6本です" },
  { q: "コウモリは鳥の仲間", a: false, note: "空を飛ぶ哺乳類です" },
  { q: "サメは魚の仲間", a: true, note: "軟骨の骨を持つ魚です" },
  { q: "サメには浮き袋がある", a: false, note: "浮き袋はなく、肝臓の油で浮きます" },
  { q: "ゴリラの学名には「ゴリラ」が入っている", a: true, note: "ニシゴリラの学名は「ゴリラ・ゴリラ」です" },
  { q: "ペンギンは鳥の仲間", a: true, note: "飛べないけれど鳥です" },
  { q: "赤道のすぐ近くに住むペンギンがいる", a: true, note: "ガラパゴスペンギンです" },
  { q: "ヒトデには脳がある", a: false, note: "脳はなく、体じゅうの神経で動きます" },
  { q: "コアラのおもな食べ物は笹の葉", a: false, note: "ユーカリの葉です" },
  { q: "タコの足は10本", a: false, note: "8本。イカが10本です" },
  { q: "タコの心臓は1つだけ", a: false, note: "3つあります" },
  { q: "「もやし」という名前の植物がある", a: false, note: "豆などの種から出た芽のことです" },
  { q: "アーモンドは桃や梅に近い仲間の植物", a: true, note: "どれもバラ科で、花もよく似ています" },
  { q: "すしネタのウニは、ウニの卵そのもの", a: false, note: "卵ではなく、卵巣や精巣です" },
  { q: "1歳未満の赤ちゃんにハチミツを食べさせてはいけない", a: true, note: "乳児ボツリヌス症のおそれがあります" },
  { q: "ところてんの原料は海藻", a: true, note: "テングサなどの海藻です" },
  { q: "日本酒の主な原料は麦", a: false, note: "お米です" },
  { q: "日本酒は蒸留酒", a: false, note: "発酵させて作る醸造酒です" },
  { q: "焼酎は蒸留酒", a: true, note: "日本の蒸留酒です" },
  { q: "ビールの苦みはホップから生まれる", a: true, note: "ホップを煮ると苦みが出ます" },
  { q: "ビールは蒸留酒", a: false, note: "麦芽を発酵させた醸造酒です" },
  { q: "トルコの首都はイスタンブール", a: false, note: "アンカラです" },
  { q: "ブラジルの首都はリオデジャネイロ", a: false, note: "ブラジリアです" },
  { q: "ブラジルの公用語はスペイン語", a: false, note: "ポルトガル語です" },
  { q: "スイスは海に面している", a: false, note: "まわりを陸に囲まれた国です" },
  { q: "スイスには公用語が4つある", a: true, note: "ドイツ語・フランス語・イタリア語・ロマンシュ語です" },
  { q: "ニュージーランドの首都はオークランド", a: false, note: "ウェリントンです" },
  { q: "サハラ砂漠があるのは南アメリカ大陸", a: false, note: "アフリカ大陸です" },
  { q: "東京都には村がある", a: true, note: "8つの村があります" },
  { q: "東京都庁は渋谷区にある", a: false, note: "新宿区です" },
  { q: "小豆島は香川県にある", a: true, note: "香川県小豆郡です" },
  { q: "淡路島は徳島県にある", a: false, note: "兵庫県です" },
  { q: "成田空港は東京都にある", a: false, note: "千葉県成田市です" },
  { q: "冥王星は今も惑星に分類されている", a: false, note: "2006年に準惑星になりました" },
  { q: "ダイヤモンドは燃える", a: true, note: "炭素でできていて、高温で酸素と反応して燃えます" },
  { q: "空気に一番多く含まれているのは酸素", a: false, note: "窒素が約8割、酸素は約2割です" },
  { q: "人類が初めて月に降り立ったのは1969年", a: true, note: "アポロ11号です" },
  { q: "人類で初めて月に降り立ったのはガガーリン", a: false, note: "アームストロング船長です" },
  { q: "囲碁は白が先に打つ", a: false, note: "黒が先です（ハンデなしの場合）" },
  { q: "「枕草子」を書いたのは紫式部", a: false, note: "清少納言です" },
  { q: "「吾輩は猫である」を書いたのは芥川龍之介", a: false, note: "夏目漱石です" },
  { q: "「吾輩は猫である」の猫には名前がない", a: true, note: "最後まで名前がつきません" },
  { q: "「ゲルニカ」を描いたのはピカソ", a: true, note: "1937年のパリ万博のために描きました" },
  { q: "「モナ・リザ」はフランスの美術館にある", a: true, note: "パリのルーヴル美術館です" },
  { q: "「モナ・リザ」を描いたのはゴッホ", a: false, note: "レオナルド・ダ・ヴィンチです" },
  { q: "ニューヨークの自由の女神はフランスから贈られた", a: true, note: "アメリカ独立100周年のお祝いです" },
  { q: "江戸幕府の将軍は全部で15人", a: true, note: "徳川家康から徳川慶喜までです" },
  { q: "江戸幕府の最後の将軍は徳川家光", a: false, note: "15代の徳川慶喜です" },
  { q: "室町幕府を開いたのは織田信長", a: false, note: "足利尊氏です" },
  { q: "第1回の近代オリンピックはアテネで開かれた", a: true, note: "1896年、ギリシャのアテネです" },
  { q: "ラグビーでは、ボールを手で前に投げてパスできる", a: false, note: "手でのパスは横か後ろだけです" },
  { q: "ラグビーのトライは1回5点", a: true, note: "そのあとのキックが決まると2点追加です" },
  { q: "ピアノは白い鍵盤より黒い鍵盤の方が多い", a: false, note: "白が52、黒が36です" },
  { q: "フルートは木管楽器", a: true, note: "金属製でも木管楽器です" },
  { q: "サックスは金管楽器", a: false, note: "リードを使うので木管楽器です" },
  { q: "十二支に猫はいる", a: false, note: "ねずみに始まり、いのししで終わります" },
  { q: "十二支の最後は犬", a: false, note: "最後はいのしし。犬は11番目です" },
];

export function startMaru(now: number, rand: Rand): MaruState {
  return {
    items: shuffle(MARU_QUESTIONS, rand).slice(0, MARU_MAX_QUESTIONS),
    index: 0,
    answers: {},
    revealed: false,
    endsAt: now + MARU_ANSWER_MS,
    out: {},
    history: [],
  };
}

/** Players not knocked out yet. */
export function maruAlive(m: MaruState, players: string[]): string[] {
  return players.filter((id) => m.out[id] === undefined);
}

/** Shows the answer and knocks out whoever was wrong. No answer counts as wrong. If everyone left was wrong, nobody goes out. */
export function closeMaruQuestion(m: MaruState, players: string[], now: number) {
  const alive = maruAlive(m, players);
  const wrong = alive.filter((id) => m.answers[id] !== m.items[m.index].a);
  if (wrong.length < alive.length) for (const id of wrong) m.out[id] = m.index;
  m.history.push({ ...m.answers });
  m.revealed = true;
  m.endsAt = now + MARU_REVEAL_MS;
}

export function maruOver(m: MaruState, players: string[]): boolean {
  return m.index + 1 >= m.items.length || maruAlive(m, players).length <= 1;
}

/** Moves on from a shown answer. Returns false when the game is over. */
export function nextMaru(m: MaruState, players: string[], now: number): boolean {
  if (maruOver(m, players)) return false;
  m.index++;
  m.answers = {};
  m.revealed = false;
  m.endsAt = now + MARU_ANSWER_MS;
  return true;
}

/** Whoever is left wins; whoever went out first loses. */
export function judgeMaru(m: MaruState, players: string[]) {
  const alive = maruAlive(m, players);
  if (alive.length === players.length) return { winners: [], losers: [] };
  const first = Math.min(...Object.values(m.out));
  return { winners: alive, losers: players.filter((id) => m.out[id] === first) };
}

// ---------------- 目つぶりお絵かき ----------------

export const METSU_MIN = 3;
export const METSU_DRAW_MS = 25_000;
/** Each needs a model drawing in Illust.tsx (type-checked there). */
export const METSU_TOPICS = [
  "家", "木", "魚", "傘", "太陽", "花", "車", "雪だるま", "ケーキ", "時計", "船", "ねこ",
  "山", "月", "星", "りんご", "メガネ", "おにぎり", "きのこ", "ハート", "風船", "鍵", "ロケット", "カタツムリ",
  "電車", "トラック", "自転車", "飛行機", "ヘリコプター", "信号機", "橋", "東京タワー", "お城", "テント", "ビル", "鳥居",
  "階段", "いぬ", "うさぎ", "ぞう", "きりん", "ぶた", "ひよこ", "ペンギン", "かめ", "へび", "カニ", "タコ",
  "クジラ", "ちょうちょ", "てんとう虫", "クモ", "くま", "アヒル", "クラゲ", "バナナ", "ぶどう", "さくらんぼ", "いちご", "すいか",
  "にんじん", "パイナップル", "だんご", "アイスクリーム", "ハンバーガー", "ドーナツ", "キャンディ", "目玉焼き", "ピザ", "プリン", "食パン", "ラーメン",
  "おでん", "ビール", "コーヒーカップ", "ワイングラス", "スマホ", "テレビ", "電球", "ろうそく", "はさみ", "えんぴつ", "本", "手紙",
  "プレゼント", "帽子", "くつ", "Tシャツ", "くつ下", "ズボン", "王冠", "指輪", "かばん", "いす", "机", "ベッド",
  "ドア", "はしご", "ハンマー", "フォーク", "スプーン", "フライパン", "旗", "太鼓", "ギター", "音符", "サッカーボール", "ダンベル",
  "雲", "雨", "雷", "虹", "火", "サボテン", "葉っぱ", "チューリップ", "ヤシの木", "UFO", "おばけ", "ロボット",
  "笑顔", "手", "磁石", "いかり", "虫めがね", "こいのぼり", "鏡もち", "クリスマスツリー", "温泉", "さいころ", "歯", "くちびる",
  "目",
] as const;
export type MetsuTopic = (typeof METSU_TOPICS)[number];

export function startMetsu(players: string[], now: number, rand: Rand): MetsuState {
  const topics = shuffle(METSU_TOPICS, rand);
  const topic = Object.fromEntries(players.map((id, i) => [id, topics[i % topics.length]]));
  const choices = Object.fromEntries(
    players.map((id) => {
      const others = shuffle(
        METSU_TOPICS.filter((t) => t !== topic[id]),
        rand,
      ).slice(0, 3);
      return [id, shuffle([topic[id], ...others], rand)];
    }),
  );
  return { stage: "draw", topic, choices, images: {}, guesses: {}, endsAt: now + METSU_DRAW_MS + 4_000 };
}

export function metsuCorrect(m: MetsuState, players: string[]): Record<string, number> {
  const c = Object.fromEntries(players.map((id) => [id, 0]));
  // Someone who drew nothing gets no points, whatever people guessed.
  for (const g of Object.values(m.guesses)) for (const [artist, t] of Object.entries(g)) if (artist in c && m.images[artist] && m.topic[artist] === t) c[artist]++;
  return c;
}

// ---------------- 罰ゲームすごろく ----------------

export const SUGO_MIN = 2;
export const SUGO_GOAL = 18;

/** The board shape: null squares get a random task from SUGO_TASKS each game. */
const SUGO_LAYOUT: (string | null)[] = [
  "スタート", null, null, null, "2マス進む", null, null, null, "1回休み", null,
  null, "3マス戻る", null, null, null, null, "2マス戻る", null, "ゴール！",
];

/** Light tasks anyone can do, drinking or not. Short, to fit a square. */
export const SUGO_TASKS = [
  "右隣の人とハイタッチ",
  "10秒間変顔",
  "好きな食べ物を3つ言う",
  "左隣の人のいいところを1つ言う",
  "動物のモノマネ",
  "最近あった小さな幸せを話す",
  "全員と握手",
  "子どもの頃の夢を発表",
  "好きな芸能人を発表",
  "決めポーズで5秒止まる",
  "次の乾杯の音頭をとる",
  "早口言葉「生麦生米生卵」を3回",
  "今日の感想を一言",
  "全員とグータッチ",
  "左隣の人とじゃんけん",
  "右隣の人とにらめっこ",
  "右隣の人をほめる",
  "正面の人に手を振る",
  "正面の人に投げキッス",
  "全員に「ありがとう」と言う",
  "いい声で「いらっしゃいませ」",
  "ロボットの動きを10秒",
  "エアギターを5秒",
  "片足立ちで10秒",
  "スクワットを3回",
  "その場でくるっと1回転",
  "好きな曲を1つ教える",
  "好きなおつまみを発表",
  "好きな季節を発表",
  "今一番行きたい場所を発表",
  "最近買ってよかったものを発表",
  "最近の小さな失敗を話す",
  "学生時代の部活を発表",
  "今朝なにを食べたか言う",
  "自分のいいところを1つ言う",
  "自分を動物にたとえる",
  "左隣の人を動物にたとえる",
  "右隣の人にあだ名をつける",
  "「あ」から始まる食べ物を3つ",
  "赤いものを3つ言う",
  "早口言葉「赤巻紙青巻紙黄巻紙」",
  "にわとりの鳴きマネ",
  "アイドル風に自己紹介",
  "アナウンサー風に自己紹介",
  "全員で「イェーイ！」と言う",
  "右隣の人と指相撲",
  "左隣の人と小指で指切り",
  "左隣の人とにらめっこ",
  "右隣の人とじゃんけん",
  "左隣の人と同じポーズをする",
  "右隣の人に「お疲れさま」と言う",
  "右隣の人の好きな食べ物を予想",
  "左隣の人を色にたとえる",
  "右隣の人を食べ物にたとえる",
  "左隣の人の似合いそうな職業を言う",
  "正面の人に指ハートを送る",
  "正面の人にウインク",
  "正面の人をほめる",
  "正面の人とエアハイタッチ",
  "全員に向かって敬礼",
  "全員に自己紹介をもう一度",
  "全員で「せーの」で拍手1回",
  "全員で5秒間だまる",
  "ニワトリ歩きを5歩",
  "ゴリラのマネを5秒",
  "ペンギン歩きを5歩",
  "ネコのマネで一言",
  "カエルのマネで1回ジャンプ",
  "セミの鳴きマネ",
  "救急車の音のマネ",
  "赤ちゃんの泣きマネ",
  "ヒーローの変身ポーズ",
  "忍者のポーズで「ニンニン」",
  "モデル歩きで3歩",
  "エアドラムを5秒",
  "エア縄跳びを5回",
  "バンザイを3回",
  "その場で3回ジャンプ",
  "両手を上げて5秒キープ",
  "目を閉じて10秒数える",
  "「ワン！」と大きな声で言う",
  "ロボットの声で自己紹介",
  "ニュース風に今の様子を伝える",
  "関西弁で一言",
  "英語で一言",
  "お相撲さん風に「ごっつぁんです」",
  "早口言葉「東京特許許可局」",
  "早口言葉「となりの客は…」",
  "「い」から始まる動物を2つ",
  "丸いものを3つ言う",
  "白いものを3つ言う",
  "くだものを5つ言う",
  "都道府県を5つ言う",
  "好きなお菓子を発表",
  "好きな飲み物を発表",
  "好きな映画を1つ教える",
  "好きなアニメかマンガを発表",
  "好きなラーメンの味を発表",
  "犬派か猫派か発表",
  "朝型か夜型か発表",
  "得意なことを1つ言う",
  "苦手な食べ物を発表",
  "子どもの頃のあだ名を言う",
  "今ほしいものを1つ言う",
  "最近笑ったことを話す",
  "昨日の夜ごはんを発表",
  "今日の自分に点数をつける",
];

export function makeSugoBoard(rand: Rand): string[] {
  const tasks = shuffle(SUGO_TASKS, rand);
  return SUGO_LAYOUT.map((sq) => sq ?? tasks.pop()!);
}

/** A room made before boards were random gets the first tasks in order. */
const OLD_BOARD = SUGO_LAYOUT.map((sq, i) => sq ?? SUGO_TASKS[SUGO_LAYOUT.slice(0, i).filter((x) => x === null).length]);

export function sugoSquares(s: SugoState): string[] {
  return s.squares ?? OLD_BOARD;
}

export function squareMove(text: string): number {
  const m = text.match(/^(\d)マス(進む|戻る)$/);
  if (!m) return 0;
  return m[2] === "進む" ? Number(m[1]) : -Number(m[1]);
}

export function startSugo(players: string[], rand: Rand): SugoState {
  return { squares: makeSugoBoard(rand), order: [...players], turn: 0, pos: Object.fromEntries(players.map((id) => [id, 0])), skip: {}, goals: [], last: null, stage: "roll" };
}

export function sugoTurn(s: SugoState): string {
  return s.order[s.turn % s.order.length];
}

/** Moves to the next player still playing, skipping 1回休み once. */
export function nextSugo(s: SugoState) {
  for (let i = 0; i < s.order.length * 2; i++) {
    s.turn++;
    const id = sugoTurn(s);
    if (s.goals.includes(id)) continue;
    if (s.skip[id]) {
      s.skip[id] = false;
      continue;
    }
    break;
  }
  s.stage = "roll";
}

export function rollSugo(s: SugoState, rand: Rand) {
  const id = sugoTurn(s);
  const die = 1 + Math.floor(rand() * 6);
  let at = Math.min(SUGO_GOAL, s.pos[id] + die);
  const square = sugoSquares(s)[at];
  const move = squareMove(square);
  let moved: number | null = null;
  if (move) {
    at = Math.max(0, Math.min(SUGO_GOAL, at + move));
    moved = at;
  }
  if (square === "1回休み") s.skip[id] = true;
  s.pos[id] = at;
  if (at >= SUGO_GOAL && !s.goals.includes(id)) s.goals.push(id);
  s.last = { id, die, square, moved };
  s.stage = "task";
}

/** With this many people it would take too long to wait for everyone, so it ends at the third goal. */
export const SUGO_SHORT_FROM = 7;
export const SUGO_SHORT_GOALS = 3;

/** How many have to reach the goal for the game to end. */
export function sugoGoalsNeeded(s: SugoState): number {
  return s.order.length >= SUGO_SHORT_FROM ? SUGO_SHORT_GOALS : s.order.length - 1;
}

export function sugoOver(s: SugoState): boolean {
  return s.goals.length >= sugoGoalsNeeded(s);
}

/** The first to the goal wins; whoever is furthest behind loses (everyone on that square). */
export function judgeSugo(s: SugoState): { winners: string[]; losers: string[] } {
  const rest = s.order.filter((id) => !s.goals.includes(id));
  const back = Math.min(...rest.map((id) => s.pos[id]));
  return { winners: s.goals.slice(0, 1), losers: rest.filter((id) => s.pos[id] === back) };
}

// ---------------- 爆弾解除 ----------------

export const DEFUSE_MIN = 3;
export const DEFUSE_MS = 180_000;
export const DEFUSE_TRIES = 3;

type Hint = { text: string; ok: (c: number[]) => boolean };

function hintPool(code: number[], rand: Rand): Hint[] {
  const pos = ["1桁目", "2桁目", "3桁目", "4桁目"];
  const hints: Hint[] = [];
  for (let i = 0; i < 4; i++) {
    const d = code[i];
    hints.push({ text: `${pos[i]}は${d % 2 ? "奇数" : "偶数"}`, ok: (c) => c[i] % 2 === d % 2 });
    const t = 2 + Math.floor(rand() * 6);
    hints.push(d > t ? { text: `${pos[i]}は${t}より大きい`, ok: (c) => c[i] > t } : { text: `${pos[i]}は${t}以下`, ok: (c) => c[i] <= t });
    hints.push({ text: `${pos[i]}は${d}`, ok: (c) => c[i] === d });
    for (let j = i + 1; j < 4; j++) {
      const s = d + code[j];
      hints.push({ text: `${pos[i]}と${pos[j]}を足すと${s}`, ok: (c) => c[i] + c[j] === s });
      hints.push(
        d > code[j]
          ? { text: `${pos[i]}は${pos[j]}より大きい`, ok: (c) => c[i] > c[j] }
          : { text: `${pos[i]}は${pos[j]}より小さい`, ok: (c) => c[i] < c[j] },
      );
    }
  }
  const absent = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter((n) => !code.includes(n));
  const n = absent[Math.floor(rand() * absent.length)];
  hints.push({ text: `${n}は使われていない`, ok: (c) => !c.includes(n) });
  const has = code[Math.floor(rand() * 4)];
  hints.push({ text: `${has}がどこかに入っている`, ok: (c) => c.includes(has) });
  return hints;
}

function allCodes(): number[][] {
  const out: number[][] = [];
  for (let a = 0; a < 10; a++)
    for (let b = 0; b < 10; b++)
      for (let c = 0; c < 10; c++)
        for (let d = 0; d < 10; d++) if (new Set([a, b, c, d]).size === 4) out.push([a, b, c, d]);
  return out;
}

/** A code with 4 different digits, and hints that together leave only it. Exact-digit hints only as a last resort. */
function makeBomb(team: Team | null, players: string[], rand: Rand): DefuseBomb {
  const code = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], rand).slice(0, 4);
  const pool = shuffle(hintPool(code, rand), rand).sort((a, b) => Number(/は\d$/.test(a.text)) - Number(/は\d$/.test(b.text)));
  let left = allCodes();
  const chosen: string[] = [];
  for (const h of pool) {
    if (left.length > 1) {
      const next = left.filter(h.ok);
      if (next.length < left.length) {
        left = next;
        chosen.push(h.text);
      }
    } else if (chosen.length < players.length) chosen.push(h.text);
    else break;
  }
  const order = shuffle(players, rand);
  const hints: Record<string, string[]> = Object.fromEntries(players.map((id) => [id, []]));
  chosen.forEach((t, i) => hints[order[i % order.length]].push(t));
  return { team, members: [...players], code: code.join(""), hints, draft: "", draftBy: null, guesses: [], solved: false };
}

/** One bomb for everyone, or with `teamOf` one per team. Codes differ, so overhearing the other team gives nothing away. */
export function startDefuse(players: string[], now: number, rand: Rand, teamOf?: (id: string) => Team | null): DefuseState {
  const bombs = teamOf
    ? (["A", "B"] as Team[]).map((t) => makeBomb(t, players.filter((id) => teamOf(id) === t), rand))
    : [makeBomb(null, players, rand)];
  return { bombs, endsAt: now + DEFUSE_MS + 3_000 };
}

export function defuseBombOf(d: DefuseState, id: string): DefuseBomb | undefined {
  return d.bombs.find((b) => b.members.includes(id));
}

export function defuseBlown(b: DefuseBomb): boolean {
  return !b.solved && b.guesses.length >= DEFUSE_TRIES;
}

/** Whether a key would change the number. The code never repeats a digit, so digits already typed don't work. */
export function canPressDefuse(b: DefuseBomb, key: string): boolean {
  if (key === "back" || key === "clear") return b.draft.length > 0;
  return /^\d$/.test(key) && b.draft.length < 4 && !b.draft.includes(key);
}

export function pressDefuse(b: DefuseBomb, id: string, key: string) {
  if (!canPressDefuse(b, key)) return;
  b.draft = key === "clear" ? "" : key === "back" ? b.draft.slice(0, -1) : b.draft + key;
  b.draftBy = id;
}

/** Tries the typed number. Returns true when that ends the round. */
export function guessDefuse(b: DefuseBomb, id: string, code: string): boolean {
  if (code.length !== 4 || code !== b.draft) return false;
  b.guesses.push({ id, code, hit: [...code].filter((c, i) => b.code[i] === c).length });
  b.draft = "";
  b.draftBy = null;
  b.solved = code === b.code;
  return b.solved || defuseBlown(b);
}

/** チーム戦: solving first wins and blowing up loses on the spot. Out of time, everyone loses. */
export function judgeDefuse(d: DefuseState): { winners: string[]; losers: string[] } {
  const anyBlown = d.bombs.some(defuseBlown);
  const wins = (b: DefuseBomb) => b.solved || (d.bombs.length > 1 && anyBlown && !defuseBlown(b));
  return {
    winners: d.bombs.filter(wins).flatMap((b) => b.members),
    losers: d.bombs.filter((b) => !wins(b)).flatMap((b) => b.members),
  };
}
