// Rules text, shown both in a game's settings and on the 準備OK screen before it starts.
import type { DaifugoRules, DefuseConfig, GameSpec, JankenConfig, MahjongConfig, Mode, NgMode, StackConfig, UmigameConfig } from "../shared/types";
import { isSkType, skSecs, type SkType } from "../shared/shinken";
import { DAIFUGO_RULE_KEYS } from "../shared/daifugo";
import { canChooseOneLoss, ONE_LOSS_DEFAULT } from "../shared/oneloss";
import { MISSION_KINDS, MISSIONS, missionsNeeded } from "../shared/traitor";
import { STICK_POINTS, BASE_POINTS, bonusesFor, DEALER_RATE, HANDS_MAX, SHARED_TURN_MS, TURN_MS } from "../shared/mahjong";
import { eggCards, turtlesEach } from "../shared/umigame";

type FixedRules = Exclude<GameSpec["game"], "timing" | "shiritori" | "kuji" | "pittari" | "janken" | "stack" | "umigame" | "defuse" | "daifugo" | "mahjong" | SkType>;

export const SEAT_RULES = [
  "いまの席の並び方を選んで、だれがどこに座っているかを合わせます。",
  "「席替えチェンジ！」を押すと、全員のスマホで同時に新しい席が発表されます。必ず全員が違う席になります。",
  "席を決めておくと、順番があるゲームはその席の時計回りで進みます。最初の人はランダムです。",
];

/** How 指スマ is played away from the phones. Shown before the game and while it is on. */
export const YUBI_STEPS = [
  "全員が両手をグーにして、前に出します。",
  "順番に「いっせーの、3！」のように数字を言い、同時に全員が好きな数だけ親指を立てます。",
  "言った数と、立った親指の合計が同じなら、言った人は片手を下ろせます。",
  "先に両手を下ろした人の勝ち、最後まで残った人の負け。",
];

export interface ChinchiroHand {
  name: string;
  /** The three dice, or null when no single throw stands for it. */
  dice: [number, number, number] | null;
  how: string;
  rate: string;
}

/** チンチロ hands, strongest first. Must match strength() and payout() in shared/chinchiro.ts (see chinchiro.test.ts). */
export const CHINCHIRO_HANDS: ChinchiroHand[] = [
  { name: "ピンゾロ", dice: [1, 1, 1], how: "1が3つ", rate: "5倍" },
  { name: "ゾロ目", dice: [6, 6, 6], how: "同じ目が3つ。大きい目ほど強い", rate: "3倍" },
  { name: "シゴロ", dice: [4, 5, 6], how: "4・5・6", rate: "2倍" },
  { name: "目", dice: [2, 2, 5], how: "2つが同じで、残り1つの数が「目」（これは5の目）。大きいほど強い", rate: "1倍" },
  { name: "役なし", dice: null, how: "3回振っても、どれもそろわない", rate: "1倍" },
  { name: "ヒフミ", dice: [1, 2, 3], how: "1・2・3。一番弱い", rate: "負けると2倍払う" },
];
export const CHINCHIRO_TIE = "同じ役なら親の勝ち";

/** Rules that don't depend on the settings. */
export const RULES: Record<FixedRules, string> = {
  bomb: "順番にマスを1つずつめくります。爆弾を引いた人が負け。",
  wordwolf: "お題について話して、1人だけ違うお題の人（ウルフ）を投票で当てます。7人以上ならウルフは2人。ウルフ以外を選んだときと、同票だったときはウルフの勝ち。見つかったウルフも、みんなのお題を当てれば逆転勝ち。",
  ngword: "自分以外のNGワードが見えます。普通に話して、相手に言わせよう。言った人を見つけたら「アウト」を押します。",
  number: "1〜100の秘密の数字が配られます。お題は3つから選べます。数字は言わずに、数字の大きさに合うものをお題の中から言って伝え合います。例：お題が「人気の食べ物」で、数字が90なら「お寿司」、10なら「ゴーヤ」。みんなの答えを聞いて、上から大きい順に並びます。間違った位置の人が負け。",
  kokon: "お題に合うものを順番に口で答えます。言えたら誰かが「言えた」を押して次の人へ。詰まった人が負け。",
  gesture: "演じる人のスマホにだけお題が出ます。声を出さずに体で表現して、ほかの人が声に出して当てます。全員1回ずつ演じます。",
  katakana: "説明する人のスマホにだけお題が出ます。カタカナの言葉を使わずに、口だけで説明します。「パン」「テレビ」のように、ふだんカタカナで書く言葉はぜんぶ禁止。ほかの人は声に出して当てます。答える人はカタカナを使ってOK。説明する人がうっかり言ったら、気づいた人が「アウト！」をタップ。1点減って次のお題に変わります。全員1回ずつ説明します。",
  hitokoto: "1人ずつ順番に、お題の一言を言います。どんな気持ちで言うかは、演じる人のスマホにだけ出ます。使えるのは声の調子と顔だけで、身ぶりとほかの言葉は禁止。ほかの人は、6つの中からどの気持ちかをこっそり選びます。一言と6つの気持ちは、1人ごとに毎回変わります。当てた人に1点、演じた人には当てた人数と同じ点。",
  dotchi: "1人ずつ順番に主役になります。主役は2択の質問にこっそり答えます。ほかの人は、主役がどっちを選んだか予想します。当たったら1点。主役は、答えにくい質問を1回だけ変えられます。答えが出たら「なんで？」と聞いてみよう。一番点が高い人の勝ち、一番低い人の負け。",
  dareno: "お題に全員が一言で答えます。答えは名前を隠して1つずつ出るので、誰の話か当てます。当たったら1点、誰にも当てられなければ書いた人に1点。自分の話が出たら、バレないように選ぶふりをします。最後に残った1つは、当てずにそのまま発表。一番点が高い人の勝ち、一番低い人の負け。",
  quiz: "全員のスマホに同じ4択が出ます。正解で1点、一番早く正解した人はさらに1点。1問ごとに全員の正解・不正解が出て、最後に全問を振り返れます。",
  match: "お題に全員がこっそり答えます。答えは必ずひらがなで書きます。同じ答えの人が1人いるごとに1点。",
  mash: "3秒のカウントダウンのあと、画面をひたすら連打。",
  liar: "自分の話を3つ書いて、1つだけウソを混ぜます。1人ずつ発表して、みんなでウソを当てます。当てたら1点、だませた人数だけ話した人に1点。",
  tel: "1人目がお題を絵に、2人目はその絵を見て言葉に、3人目はその言葉を絵に…と全員で1回ずつ回します。勝ち負けなし。",
  yamanote: "スマホはお題を出すだけです。手拍子に合わせて順番に答えて、詰まった人が負け。終わったら負けた人を選びます。",
  yubi: YUBI_STEPS.join("") + "終わったら、勝った人と負けた人をスマホで選びます。",
  roulette: "ボタンを押すと5秒カウントダウンして、参加している人から1人を指名します。「罰ゲーム」を選ぶと、やることも一緒に決まります。当たった人は、別のに変えたり、自分で決めたりできます。",
  hilo: "順番に、前の人のトランプ（1〜13、Jは11・Qは12・Kは13）より次のカードが上か下かを15秒以内に選びます。前と同じ数字は出ません。A（1）かK（13）が出たら、次の人は新しいカードで始めます。1人外れたらそこで終わり。外れた人の負けで、ほかの全員の勝ち。",
  poker: "全員に1〜13の数字が配られます。自分の数字だけ見えないので、スマホをおでこに当ててみんなに見せます。みんなの反応を見て、数字の交換は2回まで。全員で勝負して、一番大きい人の勝ち、一番小さい人の負け。",
  chicken: "画面の数字がどんどん増えていきます。好きなところでタップしてストップ。ほかの人が止めたかは分かりません。どこかに隠れた上限があり、「上限は150〜250のどこか」のように範囲だけ先に出ます。上限に一番近い数で止めた人の勝ち、一番遠い人の負け。上限を超えても続くので、少しオーバーしただけなら勝てることも。",
  chinchiro: "全員0点スタート（マイナスあり）。親は順番に全員1回ずつ（2〜3人なら2周）。子が1〜10点を賭けて、子が全員サイコロ3個を振ったあと、最後に親が振ります（役が出るまで3回まで）。親と子は1対1で勝負し、強い役の勝ち。同じ役なら親の勝ち。勝った役の倍率だけ、賭けた点が動きます。最後に一番点が多い人の勝ち、一番少ない人の負け。",
  warai: "1人ずつ順番に、自分のスマホにだけ出る変なセリフを真顔で読み上げます。笑った人はみんなでタップ。一番たくさん笑った人の負け、一度も笑わなかった人の勝ち。",
  stealth: "全員が1〜10をこっそり1つ選びます。誰とも被らなかった中で一番大きい数の人が勝ち。ほかの人と被った人は負け（被りがなければ一番小さい数の人が負け）。",
  king: "王様を1人ランダムに決めて、ほかの人には自分だけに見える番号を配ります。王様はスマホに出る命令（飲めない人もできる軽いもの）を選び、指名する番号を自分で決めて発表。勝ち負けはありません。",
  relay: "爆弾を持っている人は、お題に合うものを1つ答えてボタンでパス。20〜60秒のどこかで爆発し、そのとき持っていた人の負け。",
  nyokki: "全員で「たけのこ たけのこ ニョッキッキ！」と言ったらスタート。順番は決まっていないので、好きなタイミングで早い者勝ちに「1ニョッキ！」「2ニョッキ！」と数字をつなげて手を上げます。同時に言った人と、最後まで残った人が負け。スマホは負けた人を入力するだけです。",
  banana: "スマホに出るお題から「〇〇といったら△△」と連想をつなぐ。詰まった人が負け。リズム音も鳴らせます。",
  unubore: "指名された人がお題を3つから選び、全員が自分以外の上位3人（7人以上は5人）に匿名で投票。同時に自分が何位かを予想します。一番自分を高く見積もりすぎた人の負け、予想ぴったりの人の勝ち。",
  approx: "「東京タワーの高さは？」のような数字の問題に、だいたいで答えます。一番近い人+1点、一番遠い人−1点。最後に一番点が低い人の負け。結果画面で全問の正解とみんなの答えを振り返れます。",
  tilt: "スマホを傾けて、画面のボールを円の中に保つ。風は矢印の方向から吹いてきて、数秒ごとに向きが変わります。風はだんだん強くなり、円もだんだん狭くなります。最初に落とした人の負け。iPhoneは最初に傾きの許可が出ます。",
  stroop: "「あお」が赤い字で出るなど、文字と色が食い違います。文字の「色」を早押しで答えよう。一番早い正解は2点、ほかの正解は1点。",
  numtouch: "バラバラに並んだ1〜20を順番にタッチ。全員同時にスタート。間違えた数字を押すたびにタイムに+1秒。一番速い人の勝ち、一番遅い人の負け。",
  clap: "光が席順に回ります。自分に光が来る拍に合わせて、画面を1回たたきます。だんだん速くなり、途中で逆回りにもなります（残り2人のときは、同じ人がもう1回）。拍からズレた人、たたき忘れた人、ほかの人の番でたたいた人は脱落。最後まで残った人の勝ち、最初に脱落した人の負け。7人以上なら、残り3人になったところで終わりで、3人とも勝ちです。始まる前に、全員で8回たたいて練習します。このときにスマホごとの反応の遅れを測って差し引くので、機種や通信で不利になりません。",
  echo: "1人がスマホを3〜8回たたいて、「タン・タタ・タン」のような短いリズムを作ります。お手本がもう1回流れたら、作った人も入れて全員が一斉にまねします。比べるのはたたく間隔だけなので、たたき始めが早くても遅くても点は変わりません。リズムを作る人は順番に交代。ズレの平均が一番小さい人の勝ち、一番大きい人の負け。",
  bingo: "全員に5×5のカード（真ん中はフリー、数字は1〜50）。数字は自動で読み上げます。自分のカードにあったらタップして空け、空けるべき人が全員空けたら次の数字へ。最下位が決まるまで続けて、最初にビンゴした人の勝ち、最後までビンゴできなかった人の負け。途中で終わることもできます。",
  maru: "○か×かの問題に全員で答えます。1問10秒で、誰がどちらを選んでいるかは全員に見え、時間内なら何度でも選び直せます。間違えた人と答えなかった人はその場で脱落。最後の1人が勝ち、最初に脱落した人の負け。残っている全員が間違えた問題では誰も脱落しません（最大15問）。",
  ladder: "3文字の言葉を1文字ずつ変えて、目的の言葉にします。途中もぜんぶ、本当にある言葉でないといけません（例：くるま→くるみ→くすみ→かすみ）。変える場所を選んで、下の文字をタップ。2〜3回変えれば着きます。「か」と「が」は別の文字です。1問60秒で、30秒たつとヒントが出ます。着いた順に高い点が入り（4人なら4点・3点・2点・1点）、着けなかった人は0点。一番点が高い人の勝ち、一番低い人の負け。",
  kieta: "絵が9個、3秒だけ出ます。そのあと1つ消えて、並びも変わります。消えた絵を4つの中から早押しで選びます。答えられるのは1回だけ。一番早い正解は2点、ほかの正解は1点。絵は12個、16個と増えていきます。一番点が高い人の勝ち、一番低い人の負け。",
  paint: "全員が同じ盤を見て、マスを一斉にタップして自分のチームの色に塗ります。チームは始まるときにランダムで決まります。相手の色のマスも塗り返せます。爆弾マスを押すと、まわりの9マスをまとめて塗れます。塗ったあとは一瞬だけ次が塗れないので、連打よりも「どこを塗るか」が大事です（人数が少ないチームは、そのぶん速く塗れます）。点は2回数えます。20秒たったときの陣地が1マス1点（前半）、30秒で終わったときの陣地が1マス2点（後半）。点が一番多いチームの勝ち、一番少ないチームの負け。",
  hikari: "4色のパネルが光った順番を覚えて、全員同時に同じ順番で押します。最初は3つで、1回ごとに1つ長くなります。順番は毎回新しくなります。間違えた人と時間切れの人は脱落。残っている全員が間違えたときは、一番先まで押せた人だけが残ります。最後の1人の勝ち、最初に脱落した人の負け。12個まで押せたら、残っている人全員の勝ち。",
  sugo: "順番にサイコロを振って進み、止まったマスの軽いお題（ハイタッチ・変顔など）をやります。最初にゴールした人の勝ち、最後まで残った人の負け。7人以上のときは3人がゴールしたら終わりで、一番後ろの人の負け。",
  hoi: "1人が指す人、ほかの全員が向く人です。それぞれ方向をこっそり選び、「ホイ！」で一斉に公開。指と同じ方向を向いた人はアウト1回。アウトになっても抜けずに続けます。指す人は1回ごとに交代し、全員が同じ回数ずつ指したら終わり。アウトの回数が一番多い人の負け、一番少ない人の勝ち。全員が同じ回数なら引き分けです。",
  baba: "手札は自分のスマホにだけ表示。順番に前の人の手札から1枚引き、引いたあとは次の人に引かれます。引く人が狙っているカードは相手にも見え、手札はカードを狙われている間以外なら並べ替えOK。同じ数字の2枚は自動で捨てます。あがった人は全員の手札を見られます。最初にあがった人の勝ち、最後にジョーカーを持っていた人の負け。（3〜8人）",
  nana: "7は最初から場に並びます。場のカードのとなりの数字を順番に出していき、パスは3回まで。最初にあがった人の勝ち、最後まで手札が残った人の負け。（3〜8人）",
  doubt: "手札は1人7枚（8人なら6枚）で、残りのカードは使いません。A→2→…→Kの順に1〜4枚を裏向きで出します。ウソをついてもOK。誰かが出したあと6秒間だけ「ダウト！」と言えます。ウソなら出した人、本当ならダウトした人が場の山を全部引き取り、次の人が次の数字から続けます。全員が「スルー」を押せばすぐ次へ進みます。先に手札がなくなった人の勝ち。決まった周数（3人なら8周、4人なら8周、5人なら6周、6人なら5周、7〜8人なら4周）で終わりのときは、一番少ない人の勝ち。一番多く残った人の負け。（3〜8人）",
  slot: "自分のスマホでスロットを3回まわし、リールを1つずつ止めます。合計点が一番高い人の勝ち、一番低い人の負け。",
  daruma: "画面が緑の間だけ長押しで前に進み、赤になったらすぐ指を離す。赤で触っていたらスタートに戻されます。一番早くゴールした人の勝ち、一番遅れた人の負け。",
  ato: "手の絵と「勝て！」などの指示が出るので、正しい手を早押し。一番早い正解は2点、ほかの正解は1点、まちがいは−1点。",
  memory: "全員のスマホに同じトランプ52枚が並びます。順番に2枚めくって同じ数字のペアを探し、そろったらもう1回。取ったペアが一番少ない人の負け。",
  traitor: "全員で協力ミッションに挑みますが、1人だけ（8人以上なら2人）ミスのふりをして失敗させる「裏切り者」がいます。役は自分のスマホにだけ出ます。ミッションは15種類からランダムで、先に半分より多く（3つなら2つ、5つなら3つ）成功したら、その時点で仲間の勝ち。先に同じ数だけ失敗したら、すぐに話し合って投票します。一番票を集めた人が裏切り者なら仲間の逆転勝ち、外したら裏切り者の勝ち。同票なら1回だけ決選投票をして、また同票なら裏切り者の勝ち。負けた側は全員負け。",
  survey: "「この中で一番〇〇なのは？」に匿名で投票します。誰が誰に投票したかは誰にも見えません。勝ち負けと罰ゲームはなしです。",
};

export const TIMING_TEAM_RULE = "チームの平均で、目標から遠いチームが全員負けです。";

/** How points decide the winner in games that can be played solo or in teams. */
export function scoreRule(mode: Mode): string {
  return mode === "team" ? "チーム戦はチームの平均点で勝負。" : "一番点が高い人の勝ち、一番低い人の負け。";
}

/** ひとこと演技当て: how it is won. Everyone guesses in teams too, so nobody sits and waits. */
export function hitokotoScoreRule(mode: Mode): string {
  return (mode === "team" ? "チームは交互に演じて、相手チームの演技も全員で当てます。" : "") + scoreRule(mode);
}

/** ジェスチャー当て: who gets the points, then how it is won. */
export function gestureScoreRule(mode: Mode): string {
  return (mode === "team" ? "1つ当ててもらえるごとに、演じた人に1点。" : "1つ当たるごとに、演じた人と当てた人に1点ずつ。") + scoreRule(mode);
}

/** カタカナ禁止説明: who judges in teams, who gets the points, then how it is won. */
export function katakanaScoreRule(mode: Mode): string {
  return (mode === "team" ? "答えるのは同じチームの人、「アウト！」を押すのは相手チームの人。1つ当ててもらえるごとに、説明した人に1点。" : "1つ当たるごとに、説明した人と当てた人に1点ずつ。") + scoreRule(mode);
}

export function shiritoriRules(mode: Mode): string {
  return mode === "solo"
    ? "時間がなくなるまで順番に描き続けます。描いたものの名前を書くと次の人へ。しりとりをつなげなかった人（最初の文字が違う・「ん」で終わる・白紙）が負け。描けないときは1人1回だけパスできます。"
    : "チームごとに同時に、時間がなくなるまで順番に描き続けます。つながった枚数が多いチームの勝ち。描けないときは1人1回だけパスできます。各チーム2人以上必要です。";
}

export function kujiRules(hits: number, misses: number, players?: number): string {
  const safe = players === undefined ? "どちらでもないくじはセーフ。" : `参加者${players}人なので、残り${Math.max(0, players - hits - misses)}枚はセーフ。`;
  return `当たりを引いた人の勝ち、ハズレを引いた人の負け。${safe}人数分のくじが並ぶので、早い者勝ちで1枚選びます。結果は本人にしか見えず、全員引いたら発表。`;
}

export function pittariRules(mode: Mode): string {
  return (
    "目標の数字が出ます。話したら負け！相談なしで1〜10をこっそり選び、全員選んだら「結果を見る」。合計がぴったりになるまで何回でも繰り返します。" +
    (mode === "team" ? "チームごとに別の目標で同時にスタート。少ない回数でそろえたチームの勝ち。各チーム2人以上。" : "全員で協力。話した人だけ負けです。")
  );
}

export function stackRules({ mode, race }: StackConfig): string {
  return (
    "順番に、左右に動くブロックをタップで落として積み上げます。はみ出した分は削れて細くなります。" +
    (mode !== "team"
      ? "下の段から外して崩した人の負け。"
      : race
        ? "チームごとに自分たちのタワーを同時に積みます。下の段から外して崩れたら、そこで記録が決まり。高く積んだチームの勝ち。"
        : "1つのタワーに、チームAとチームBが交互に積みます。下の段から外して崩した人のチームが全員負け。")
  );
}

export function defuseRules(mode: DefuseConfig["mode"]): string {
  return (
    "1人ずつ違うヒント（「左から2番目は奇数」など）が配られます。口で伝え合って、時限爆弾が爆発する前に4けたの解除コードを当てよう。制限時間は3分です。" +
    (mode === "team"
      ? "コードとヒントはチームごとに別々なので、相手に聞かれても大丈夫。番号は同じチームの誰でも押せて、打っている番号は相手チームにも見えます。" +
        "チャンスは各チーム3回。先に解除したチームの勝ち、3回間違えたチームはその場で爆発して負け。時間切れなら両チームとも負け。"
      : "番号は誰でも押せて、打っている番号は全員に見えます。チャンスは3回。成功なら全員の勝ち、失敗なら全員の負け。")
  );
}

export function jankenRules({ rule, oya }: JankenConfig): string {
  if (oya)
    return (
      "ランダムに選ばれた親1人と、ほかの全員が一斉にジャンケン。手は10秒以内に選びます。" +
      (rule === "win"
        ? "親に勝った人だけ残り、あいこと負けは抜けます。最後の1人が勝ち、最初に抜けた人が負け。誰も親に勝てなかったらやり直し。"
        : "親に負けた人だけ残り、あいこと勝ちは抜けます。最後の1人が負け、最初に抜けた人が勝ち。誰も親に負けなかったらやり直し。") +
      "親には勝ち負けがつきません。"
    );
  const how =
    rule === "win"
      ? "全員が10秒以内に手を選んで一斉にジャンケン。勝った人だけ残り、最後の1人が勝ち。最初に抜けた人が負け。"
      : rule === "lose"
        ? "全員が10秒以内に手を選んで一斉にジャンケン。負けた人だけ残り、最後の1人が負け。"
        : "全員で一斉にジャンケンしたあと、勝ったグループと負けたグループが同時にそれぞれ続けて、全員の順位が決まるまで勝負します。1位が勝ち、最下位が負け。";
  return how + "3種類の手が出たり全員同じ手だったりしたらあいこで、やり直しです。";
}

const DAIFUGO_BASE =
  "ダイヤの3を持っている人から始めます。3が一番弱く2が一番強い。同じ数字ならまとめて出せて、場にカードがあれば同じ枚数でより強いカードを出します。" +
  "パスしても、誰かが出せばまた参加できます。ほかの全員がパスしたら場が流れ、最後に出した人から再開。最初にあがった人の勝ち（大富豪）、最後の人の負け（大貧民）。";

/** Local rules for 大富豪: `text` is one sentence, shown next to the switch and in the rules. */
export const DAIFUGO_RULES: Record<keyof DaifugoRules, { name: string; text: string }> = {
  revolution: { name: "革命", text: "同じ数字を4枚以上出すと、強さがずっと逆になる" },
  eight: { name: "8切り", text: "8を出すと場が流れて、続けて出せる" },
  jback: { name: "Jバック", text: "Jを出すと、場が流れるまで強さが逆になる" },
  skip5: { name: "5スキップ", text: "5を出した枚数だけ、次の人を飛ばす" },
  give7: { name: "7渡し", text: "7を出した枚数まで、次の人に手札を渡せる" },
  drop10: { name: "10捨て", text: "10を出した枚数まで、手札を捨てられる" },
  bombQ: { name: "Qボンバー", text: "Qを出した枚数まで数字を指定し、全員がその数字を捨てる" },
  joker: { name: "ジョーカー", text: "1枚入る。1枚で出すと最強、ほかのカードの代わりにもなる" },
  spade3: { name: "スペ3返し", text: "1枚で出たジョーカーに♠3で勝てて、場が流れる" },
  stairs: { name: "階段", text: "同じマークで3枚以上続いた数字をまとめて出せる" },
  lock: { name: "しばり", text: "同じマークが続くと、場が流れるまでそのマークしか出せない" },
  foul: { name: "反則あがり", text: "2（革命中は3）・ジョーカー・8切りの8であがると大貧民" },
  fall: { name: "都落ち", text: "前回の大富豪は、ほかの人が先にあがると大貧民になる" },
  swap: { name: "カード交換", text: "2回目から、大貧民の強い2枚と大富豪の弱い2枚を自動で交換（4人以上なら貧民と富豪も1枚）" },
  timer: { name: "制限時間", text: "1回30秒。時間切れは自動でパス" },
};

export const DAIFUGO_RULE_GROUPS: { label: string; keys: (keyof DaifugoRules)[] }[] = [
  { label: "カードの効果", keys: ["revolution", "eight", "jback", "skip5", "give7", "drop10", "bombQ"] },
  { label: "ジョーカー", keys: ["joker", "spade3"] },
  { label: "出し方", keys: ["stairs", "lock"] },
  { label: "あがり方・次のゲーム", keys: ["foul", "fall", "swap"] },
  { label: "時間", keys: ["timer"] },
];

export function daifugoRulesOn(rules: Partial<DaifugoRules> | undefined): (keyof DaifugoRules)[] {
  return DAIFUGO_RULE_KEYS.filter((k) => rules?.[k]);
}

function daifugoText(rules: Partial<DaifugoRules>): string {
  const on = daifugoRulesOn(rules);
  // Each rule stays one line, so the 。 inside its text becomes a comma.
  return DAIFUGO_BASE + (on.length === 0 ? "ローカルルールはなしです。" : on.map((k) => `【${DAIFUGO_RULES[k].name}】${DAIFUGO_RULES[k].text.replace(/。/g, "、")}。`).join(""));
}

export const MAHJONG_LAPS: Record<MahjongConfig["laps"], string> = { 0: "1回だけ", 1: "親が1周", 2: "親が2周" };

/** The rules that can be left out of ミニ麻雀. */
export const MAHJONG_OPTIONS: Record<"riichi" | "safe", { name: string; text: string }> = {
  riichi: { name: "リーチ", text: "あと1枚で上がれるときに宣言できる。上がると点が増えるが、全員に知られて手牌も変えられなくなる" },
  safe: { name: "自分が捨てた牌では人から上がれない", text: "その人が前に捨てたのと同じ牌は、その人には安全に捨てられる" },
};

export const MAHJONG_BASICS =
  "牌は赤・青・緑の1〜9だけ。手持ちは5枚です。自分の番に1枚引いて、いらない1枚を捨てます。" +
  "3枚組を2つそろえたら上がり。3枚組は、同じ牌3枚か、同じ色の続き番号3枚（3・4・5など）です。" +
  "ほかの人が捨てた牌でも上がれます。";

const riichiStick = `リーチするときは「リーチ棒」として${STICK_POINTS}点を出し、次に上がった人が全部もらう。誰も上がらなければ、次の回に持ち越し。`;

/** `players` is left out in the game list, where nobody has been chosen yet. */
export function mahjongRules(config: MahjongConfig, players?: number): string {
  const shared = "2〜3人で1つの手牌を一緒に見て、相談しながら遊びます。先に捨てた人の操作で決まり。勝ち負けも一緒です。";
  return (
    MAHJONG_BASICS +
    "上がれるときはボタンが光ります。" +
    (config.riichi ? `${MAHJONG_OPTIONS.riichi.name}：${MAHJONG_OPTIONS.riichi.text}。${riichiStick}` : "") +
    (config.safe ? `${MAHJONG_OPTIONS.safe.name}：${MAHJONG_OPTIONS.safe.text}。` : "") +
    `自分で引いて上がると、ほかの全員から点をもらいます。人が捨てた牌で上がると、捨てた人が全員分を1人で払います。` +
    `点は、上がりが${BASE_POINTS}点と、次のボーナスです。` +
    bonusesFor(config).map((b) => `${b.name}（+${b.points}点）：${b.how}。`).join("") +
    `持ち時間は1回${TURN_MS / 1000}秒で、過ぎると引いた牌を自動で捨てます。` +
    (players === undefined ? `${HANDS_MAX + 1}人以上のときは、${shared.replace("。", `（持ち時間は${SHARED_TURN_MS / 1000}秒）。`)}` : players > HANDS_MAX ? shared.replace("。", `（持ち時間は${SHARED_TURN_MS / 1000}秒）。`) : "") +
    (config.laps === 0
      ? "1回だけの勝負です。"
      : `最初に引く人が「親」で、1回ごとに交代します。親が上がると点は${DEALER_RATE}倍。${config.laps === 2 ? "全員が2回ずつ" : "全員が1回ずつ"}親をやったら終わりです。`) +
    "最後に一番点が多い人の勝ち、一番少ない人の負け。"
  );
}

export const UMIGAME_LENGTHS: Record<UmigameConfig["length"], { name: string; time: string }> = {
  short: { name: "短縮版", time: "約5〜10分" },
  full: { name: "通常版", time: "約20分" },
};

export function umigameRules(length: UmigameConfig["length"], players?: number): string {
  return (
    "サイコロを1個ずつ、最大3個まで振ります。「合計×振った個数」だけ進みますが、合計が8以上になったら失敗でいかだに戻ります。" +
    "ほかのカメがいるマスに止まると、その上に乗ります。下のカメが動くと、上のカメも一緒に運ばれます。" +
    "上に誰か乗っているときは、2個目から先を振るかどうかは一番上のカメの人が決めます。" +
    "21マス目に着くか通り過ぎると、一番上のカメの人だけがたまごカード（1〜6個）をもらえます。途中の持ち点は自分にしか見えません。" +
    `カード${players === undefined ? "" : `${eggCards(length, players)}枚`}がなくなったら、次に着いたカメが最後の巣のたまご7個をもらって終了。` +
    "たまごが一番多い人の勝ち、一番少ない人の負け。" +
    (players === undefined || turtlesEach(players) === 2 ? "2〜3人のときは1人2匹で、自分の番に2匹とも動かします。" : "")
  );
}

const SURVIVAL_SOLO = "最後まで残った人の勝ち、最初に脱落した人の負け。";
const SURVIVAL_TEAM = "2チームが交互に答えます。残った人数が多いチームの勝ち。";

const LAP_RULE = "1周の全員が脱落したときは、全員復活します。";

/** The 真剣遊戯 games: how to play, then how it is won in 個人戦 and in チーム戦. */
const SK_RULES: Record<SkType, { how: string; solo: string; team: string }> = {
  gocha: {
    how: "バラバラの文字をタップして、ヒントに合う言葉に並べ替えます。問題は3段階。1段階目は全部の文字を使い、2段階目はいらない文字が1つまざり、3段階目は「元の言葉」から1文字抜いて別の言葉を作ります。時間内なら何度でもやり直せて、残り7秒で最初の1文字が出ます。正解で1点、一番早い正解は2点。",
    solo: scoreRule("solo"),
    team: scoreRule("team"),
  },
  moji2: {
    how: "お題に合う言葉を、リズムに合わせて口でつなぎます。最初の人は言葉の頭の2文字だけを言い、次の人は続きを言ってから、新しい言葉の頭の2文字を渡します。例：お題が「都道府県」なら「とう」→「きょう、なが」→「さき、ひろ」。「ちば」のような2文字の言葉は使えません。言ったらアウト。小さい「っ」は1文字、「きょ」のような文字は合わせて1文字。間違えた人・遅れた人・同じ言葉を言った人は、だれかが「アウト」を押して脱落。脱落するたびにお題が変わります。",
    solo: SURVIVAL_SOLO,
    team: SURVIVAL_TEAM,
  },
  taku2: {
    how: "「高いのはどっち？」のような2択に、1人ずつ順番に6秒以内で答えます。正解した方は次の問題にも残ります。間違えた人と時間切れの人は脱落。1周ごとにテーマが変わります。" + LAP_RULE,
    solo: SURVIVAL_SOLO,
    team: SURVIVAL_TEAM,
  },
  limit: {
    how: "1周ごとに、くじで1人ずつ文字数が決まります。制限時間（5〜30秒から選べます）以内に、その文字数でしりとりを続けて口で答えます。だれかが「言えた」か「アウト」を押して判定します。小さい文字も「ー」も1文字と数え、「ん」で終わったらアウト。後半は「ジャンル」（文字数は自由）と「7文字」のくじが入ります。7文字を言えたら、次のアウトを1回だけ防げます。" + LAP_RULE,
    solo: SURVIVAL_SOLO,
    team: SURVIVAL_TEAM,
  },
  ghost: {
    how: "5〜6体のおばけがせまってきます。目の前に来る前に、仲間はずれの2体をタップしてたたきます。前半は、4体に共通する「決まり」を見つけて、合わない2体をたたく問題。後半は、いらない2文字をたたいて、残りの文字でヒントに合う言葉を作る問題。たたけるのは1問に1回だけ。正解で1点、一番早い正解は2点。",
    solo: scoreRule("solo"),
    team: scoreRule("team"),
  },
  kakehoi: {
    how: "指す人と向く人が、こっそり方向を選んで同時に公開します。向く人は、向いた方向の点をもらえます（右100点、上50点、左30点、下10点）。でも指と同じ方向を向いたら「ドボン」で、それまでにためた点がぜんぶ0点に。指す人に点は入りません。",
    solo: "1人が指す人、ほかの全員が向く人。全員が同じ回数ずつ指す人をやります。" + scoreRule("solo"),
    team: "各チームから1人ずつ出て勝負し、点はチームでためます。指す側と向く側は毎回交代。点が高いチームの勝ち。",
  },
  kakejan: {
    how: "グー・チョキ・パーのカードが3枚ずつランダムに配られます。好きな手を1枚足し、だれと当たってもあいこになる「強制あいこ」も1枚もらって、全部で5枚。1枚ずつ同時に出して5回勝負し、使ったカードは戻りません。配られるカードは全体で同じ数ずつなので、自分の手札から相手の手札を読めます。",
    solo: "ランダムに2人組になって同時に勝負（奇数なら1組だけ3人）。組の中で一番多く勝った人の勝ち、一番少ない人の負け。",
    team: "チームで相談して1枚を選びます。先にタップした人のカードで決まり。多く勝ったチームの勝ち。",
  },
};

/** Games whose チーム戦 is played differently, not only scored differently. */
export type TeamGame = "warai" | "relay" | "approx" | "tilt" | "numtouch" | "ladder";
const TEAM_RULES: Record<TeamGame, string> = {
  warai:
    "2チームが交互に、1人ずつ変なセリフを読んで相手チームを笑わせます。セリフは読む人のスマホにだけ出ます。がまんするのは相手チームだけで、読む側は笑ってもOK。笑った人はみんなでタップ。笑った回数が少ないチームの勝ち（人数が違うときは1人あたりの回数で比べます）。",
  relay:
    "爆弾は2チームの間を行ったり来たりします。持っている人は、お題に合うものを1つ答えてボタンで相手チームにパス。20〜60秒のどこかで爆発し、そのとき持っていた人のチームが全員負け。",
  approx:
    "「東京タワーの高さは？」のような数字の問題に、チームで相談して答えを1つ出します。だれか1人が入力すればチームの答えになり、相手が答えるまでは変えられます。正解に近いチームに1点。最後に点が多いチームの勝ち。結果画面で全問の正解と両チームの答えを振り返れます。",
  tilt:
    "全員同時に、スマホを傾けて画面のボールを円の中に保ちます。風は矢印の方向から吹いてきて、数秒ごとに向きが変わります。風はだんだん強くなり、円もだんだん狭くなります。落とした人は、残った仲間のボールを見て応援。先に全員が落としたチームの負け。60秒たったら、残っている人数が多いチームの勝ち。iPhoneは最初に傾きの許可が出ます。",
  ladder:
    "3文字の言葉を1文字ずつ変えて、相手より先に目的の言葉にします。途中もぜんぶ、本当にある言葉でないといけません。チーム戦は4〜5回変える少し長い問題です。使える文字はチームのみんなのスマホに分かれているので、「最初を『か』にできる人！」と声をかけ合おう。だれかが変えると、チーム全員の画面が変わります。1問2分で、1分たつとヒントが出ます。先に着いたチームに1点。点が多いチームの勝ち。各チーム2人以上必要です。",
  numtouch:
    "1〜20の数字が、チーム全員のスマホにバラバラに配られます。「次、7だれ？」と声をかけ合って、1から順番に自分の数字をタッチ。5秒止まると、いま必要な数字が画面に出ます。間違えるとチーム全員が1秒押せません。先に20まで押したチームの勝ち。90秒たったら、先に進んでいるチームの勝ち。各チーム2人以上必要です。",
};

export function teamGameRules(game: TeamGame, mode: Mode | undefined): string {
  return mode === "team" ? TEAM_RULES[game] : RULES[game];
}

export const NG_MODE_NAMES: Record<NgMode, string> = { solo: "個人戦", team: "チーム戦（公開）", secret: "チーム戦（秘密）" };
const NG_RULES: Record<NgMode, string> = {
  solo: RULES.ngword + "最後まで残った人の勝ち。",
  team: "2チームに分かれて、相手チームにNGワードを言わせます。見えるのは相手チームの言葉だけで、自分と仲間の言葉はわかりません。相手が言ったら「アウト」を押します。先に全員アウトになったチームの負け。時間切れなら、残っている人の割合が多いチームの勝ち。各チーム2人以上必要です。",
  secret: "チームは始まるときにランダムで決まり、自分がどちらかだけわかります。自分以外の全員のNGワードが見えるので、普通に話して言わせよう。言った人を見つけたら、誰でも「アウト」を押せます。アウトになった人は、その場でチームが公開されます。「何チーム？」と聞くのも、ウソをつくのもOK。先に全員アウトになったチームの負け。時間切れなら、残っている人の割合が多いチームの勝ち。",
};

const WOLF_THREE_RULES =
  "お題は3つ。ほとんどの人は同じお題で、2人だけ違うお題の人（ウルフ）がいます。ウルフどうしもお題が違います。話し合って、ウルフのどちらか1人を投票で当てれば市民の勝ち。ウルフ以外を選んだときと、同票だったときはウルフの勝ち。見つかっても、ウルフのどちらかがみんなのお題を当てれば、ウルフ2人の逆転勝ち。4人以上で遊べます。";

export function wolfRules(topics: number | undefined): string {
  return topics === 3 ? WOLF_THREE_RULES : RULES.wordwolf;
}

export function ngRules(mode: NgMode | undefined): string {
  return NG_RULES[mode ?? "solo"];
}

export function skRules(game: SkType, mode: Mode): string {
  return SK_RULES[game].how + SK_RULES[game][mode];
}

/** The rules of the chosen game with its settings, one sentence per line. */
export function rulesFor(spec: GameSpec, players: number, oneLoss = false): string[] {
  const text = rulesText(spec, players);
  return sentences(oneLoss && canChooseOneLoss(spec) ? oneLossText(spec, text) : text);
}

/** 終わり方, as the choice before a game and the game list call it. */
export const ENDINGS = { oneLoss: "1人負けたら終わり", toEnd: "最後まで続ける" };

const ONE_OUT = "だれかが脱落したら終わりで、その人の負け、ほかの全員の勝ち。";
const NANA_END = "最初にあがった人の勝ち、最後まで手札が残った人の負け。";

/** What changes in the rules with 1人負けたら終わり: [sentence, what it becomes]. Every one must be in the text (see oneloss.test.ts). */
function oneLossChanges(spec: GameSpec): [string, string][] {
  switch (spec.game) {
    case "ngword":
      return [["最後まで残った人の勝ち。", "1人アウトになったら終わりで、その人の負け、ほかの全員の勝ち。"]];
    case "nana":
      return [[NANA_END, `4回目のパスはアウトで、そこで終わり。アウトの人の負け、ほかの全員の勝ち。アウトが出なければ、${NANA_END}`]];
    case "clap":
      return [
        ["（残り2人のときは、同じ人がもう1回）", ""],
        ["最後まで残った人の勝ち、最初に脱落した人の負け。7人以上なら、残り3人になったところで終わりで、3人とも勝ちです。", ONE_OUT],
      ];
    case "hikari":
      return [["最後の1人の勝ち、最初に脱落した人の負け。", ONE_OUT]];
    case "maru":
      return [["最後の1人が勝ち、最初に脱落した人の負け。", ONE_OUT]];
    case "tilt":
      return [["最初に落とした人の負け。", "1人落としたら終わりで、その人の負け、ほかの全員の勝ち。"]];
    case "moji2":
      return [["脱落するたびにお題が変わります。", ""], [SURVIVAL_SOLO, ONE_OUT]];
    case "taku2":
    case "limit":
      return [[LAP_RULE, ""], [SURVIVAL_SOLO, ONE_OUT]];
    case "janken":
      return spec.config.oya
        ? [["親に勝った人だけ残り、あいこと負けは抜けます。最後の1人が勝ち、最初に抜けた人が負け。", "親に勝った人の勝ち、あいこと負けの人の負けで、1回で終わりです。"]]
        : [["勝った人だけ残り、最後の1人が勝ち。最初に抜けた人が負け。", "勝ち負けがついたら、そこで終わりです。"]];
    default:
      return [];
  }
}

function oneLossText(spec: GameSpec, text: string): string {
  return oneLossChanges(spec).reduce((t, [from, to]) => t.replace(from, to), text);
}

function rulesText(spec: GameSpec, players: number): string {
  switch (spec.game) {
    case "timing": {
      const { mode, loserCount } = spec.config;
      return (
        "画面をタップしてスタート。目標タイムぴったりだと思ったら、もう一度タップしてストップ。" +
        (mode === "team" ? TIMING_TEAM_RULE : `目標に一番近い人の勝ち、遠い人から${loserCount}人が負け。`)
      );
    }
    case "shiritori":
      return shiritoriRules(spec.config.mode);
    case "kuji":
      return kujiRules(spec.config.hits, spec.config.misses, players);
    case "pittari":
      return pittariRules(spec.config.mode);
    case "stack":
      return stackRules(spec.config);
    case "defuse":
      return defuseRules(spec.config.mode);
    case "janken":
      return jankenRules(spec.config);
    case "umigame":
      return umigameRules(spec.config.length, players);
    case "mahjong":
      return mahjongRules(spec.config, players);
    case "daifugo":
      return daifugoText(spec.config);
    case "warai":
    case "relay":
    case "approx":
    case "tilt":
    case "numtouch":
    case "ladder":
      return teamGameRules(spec.game, spec.config.mode);
    case "wordwolf":
      return wolfRules(spec.config.topics);
    case "ngword":
      return ngRules(spec.config.mode);
    case "gesture":
      return RULES.gesture + gestureScoreRule(spec.config.mode);
    case "katakana":
      return RULES.katakana + katakanaScoreRule(spec.config.mode);
    case "hitokoto":
      return RULES.hitokoto + hitokotoScoreRule(spec.config.mode);
    case "quiz":
    case "match":
    case "mash":
      return RULES[spec.game] + scoreRule(spec.config.mode);
    default:
      return isSkType(spec.game) ? skRules(spec.game, (spec.config as { mode: Mode }).mode) : RULES[spec.game as FixedRules];
  }
}

const HIGH_SCORE = (mode: Mode) => (mode === "team" ? "平均点が高いチームの勝ち" : "一番点が高い人の勝ち、低い人の負け");
const LAST_ONE = (mode: Mode) => (mode === "team" ? "残った人数が多いチームの勝ち" : "最後まで残った人の勝ち、最初に脱落した人の負け");

/**
 * The three things to know before a game with long rules: what you do, what to watch out for, how it is won.
 * null for games whose rules are short enough to show whole (5 lines or more need an entry; see rules.test.ts).
 */
export function pointsFor(spec: GameSpec, oneLoss = false): string[] | null {
  const points = usualPoints(spec);
  if (!points || !oneLoss || !canChooseOneLoss(spec)) return points;
  const changed: Partial<Record<GameSpec["game"], [string, string]>> = {
    clap: ["だんだん速くなり、逆回りにもなる", ONE_LOSS_POINT],
    hikari: ["1回ごとに1つ長くなる", ONE_LOSS_POINT],
    maru: ["時間内なら選び直せる。みんなの選択も見える", ONE_LOSS_POINT],
    tilt: [points[1], "1人落としたら終わり。その人の負けで、ほかの全員の勝ち"],
    moji2: [points[1], `遅れたり間違えたりしたら脱落。${ONE_LOSS_POINT}`],
    taku2: [points[1], `間違いと時間切れは脱落。${ONE_LOSS_POINT}`],
    limit: [points[1], `言えなければ脱落。${ONE_LOSS_POINT}`],
    janken: ["親に勝った人の勝ち。あいこと負けの人は負け", "1回で終わり（誰も親に勝てなかったらやり直し）"],
  };
  return [points[0], ...changed[spec.game]!];
}

const ONE_LOSS_POINT = "だれかが脱落したら終わり。その人の負けで、ほかの全員の勝ち";

function usualPoints(spec: GameSpec): string[] | null {
  switch (spec.game) {
    case "traitor":
      return [
        `全員で協力ミッションに挑戦。先に${missionsNeeded(spec.config.missions)}つ成功したら仲間の勝ち`,
        "ミスのふりをして失敗させる「裏切り者」がまざっている。役は自分のスマホで確認",
        `先に${missionsNeeded(spec.config.missions)}つ失敗したら投票。裏切り者を当てれば仲間の逆転勝ち、外せば裏切り者の勝ち`,
      ];
    case "ngword":
      if (spec.config.mode === "team")
        return ["相手チームの言葉だけ見える。自分と仲間の言葉はわからない", "普通に話して、相手が言ったら「アウト」を押す", "先に全員アウトになったチームの負け"];
      if (spec.config.mode === "secret")
        return ["誰がどのチームかは秘密。わかるのは自分のチームだけ", "NGワードを言った人に「アウト」を押すと、その人のチームが公開される", "先に全員アウトになったチームの負け。チームのウソはOK"];
      return null;
    case "gesture":
      return [
        "お題を、声を出さずに体だけで表現する",
        "ほかの人は、声に出して当てる",
        spec.config.mode === "team" ? "演じた人に点が入る。平均点が高いチームの勝ち" : "演じた人と当てた人に1点ずつ。一番点が高い人の勝ち",
      ];
    case "katakana":
      return [
        "カタカナの言葉を使わずに、お題を口だけで説明する",
        spec.config.mode === "team" ? "うっかり言ったら、相手チームが「アウト！」をタップ。1点減る" : "うっかり言ったら、気づいた人が「アウト！」をタップ。1点減る",
        spec.config.mode === "team" ? "当ててもらえたら1点。平均点が高いチームの勝ち" : "当たったら、説明した人と当てた人に1点ずつ。一番点が高い人の勝ち",
      ];
    case "hitokoto":
      return ["お題の一言を、自分のスマホにだけ出た気持ちで言う。声の調子と顔だけで演じる", "ほかの人は、6つの中からどの気持ちかを選ぶ。お題は1人ごとに変わる", `当てた人に1点、演じた人に当てた人数と同じ点。${HIGH_SCORE(spec.config.mode)}`];
    case "dotchi":
      return ["1人ずつ主役になって、2択の質問にこっそり答える", "ほかの人は、主役がどっちを選んだか予想する", "当たったら1点。一番点が高い人の勝ち、低い人の負け"];
    case "dareno":
      return ["お題に全員が一言で答える。答えは名前を隠して1つずつ出る", "誰の話か当てる。自分の話が出たら、バレないように選ぶふりをする", "当たったら1点、誰にも当てられなければ書いた人に1点。一番点が高い人の勝ち、低い人の負け"];
    case "number":
      return ["1〜100の数字が配られる。数字は言わずに、大きさに合うものをお題の中から言う", "例：お題が「人気の食べ物」で、90なら「お寿司」、10なら「ゴーヤ」", "みんなで大きい順に並ぶ。間違った位置の人が負け"];
    case "yubi":
      return ["順番に数字を言い、同時に全員が好きな数だけ親指を立てる", "言った数と、立った親指の合計が同じなら、片手を下ろせる", "先に両手を下ろした人の勝ち。最後にスマホで勝ち負けを選ぶ"];
    case "chicken":
      return ["増えていく数字を、好きなところでタップして止める", "隠れた上限は、最初に出る範囲のどこか。超えてもすぐ負けにはならない", "上限に一番近い人の勝ち、一番遠い人の負け"];
    case "pittari":
      return ["1〜10をこっそり1つ選んで、合計を目標の数字にぴったり合わせる", "相談は禁止。話したら負け！", spec.config.mode === "team" ? "少ない回数でそろえたチームの勝ち" : "ぴったりになるまで、全員で協力して繰り返す"];
    case "chinchiro":
      return ["子が1〜10点を賭けてサイコロを振り、最後に親が振る", `親と子で1対1の勝負。強い役の勝ちで、${CHINCHIRO_TIE}`, "親が全員に回って、一番点が多い人の勝ち、少ない人の負け"];
    case "warai":
      return spec.config.mode === "team" ? ["2チームが交互に、変なセリフを読んで相手チームを笑わせる", "がまんするのは相手チームだけ。笑った人はみんなでタップ", "笑った回数が少ないチームの勝ち"] : null;
    case "approx":
      return spec.config.mode === "team" ? ["チームで相談して、数字の答えを1つ出す", "だれか1人が入力すれば、チームの答えになる", "正解に近いチームに1点。点が多いチームの勝ち"] : null;
    case "numtouch":
      return spec.config.mode === "team" ? ["1〜20の数字が、チーム全員のスマホにバラバラに配られる", "声をかけ合って、1から順番に押す。間違えるとチーム全員が1秒押せない", "先に20まで押したチームの勝ち"] : null;
    case "tilt":
      return ["スマホを傾けて、ボールを円の中に保つ", "風の向きが変わり、円もだんだん狭くなる", spec.config.mode === "team" ? "先に全員が落としたチームの負け" : "最初に落とした人の負け"];
    case "clap":
      return ["光が自分に来る拍で、画面を1回たたく", "だんだん速くなり、逆回りにもなる。ズレたら脱落", "最後まで残った人（7人以上なら最後の3人）の勝ち、最初に脱落した人の負け"];
    case "echo":
      return ["1人が3〜8回たたいて、リズムを作る", "お手本のあと、全員が一斉にまねする。たたき始めは早くても遅くてもOK", "ズレが一番小さい人の勝ち、一番大きい人の負け"];
    case "paint":
      return ["マスをタップして、チームの色に塗る。相手の色も塗り返せる", "爆弾マスは、まわりの9マスをまとめて塗れる", "20秒の時点の陣地が1マス1点、30秒で終わったときの陣地が1マス2点。合計が多いチームの勝ち"];
    case "bingo":
      return ["出た数字が自分のカードにあったら、タップして空ける", "空ける人が全員空けたら、次の数字へ進む", "最初にビンゴした人の勝ち、最後までできなかった人の負け"];
    case "ladder":
      return spec.config.mode === "team"
        ? ["1文字ずつ変えて、目的の言葉にする。途中も本当にある言葉だけ", "使える文字は、チームのみんなのスマホに分かれている。声をかけ合おう", "先に着いたチームに1点。点が多いチームの勝ち"]
        : ["1文字ずつ変えて、目的の言葉にする。途中も本当にある言葉だけ", "変える場所を選んで、下の文字をタップ。30秒たつとヒントが出る", `着いた順に高い点（4人なら4・3・2・1点）。${HIGH_SCORE("solo")}`];
    case "kieta":
      return ["3秒だけ出る絵を覚える", "1つ消えて、並びも変わる。消えた絵を早押しで選ぶ（1回だけ）", `一番早い正解は2点、ほかの正解は1点。${HIGH_SCORE("solo")}`];
    case "hikari":
      return ["パネルが光った順番を覚えて、同じ順番で押す", "1回ごとに1つ長くなる。間違えたら脱落", LAST_ONE("solo")];
    case "maru":
      return ["問題に、10秒以内に○か×で答える", "時間内なら選び直せる。みんなの選択も見える", "間違えたら脱落。最後の1人の勝ち、最初に脱落した人の負け"];
    case "hilo":
      return ["次のカードが、前のカードより上か下かを15秒以内に選ぶ", "A（1）かK（13）が出たら、次の人は新しいカードから", "最初に外れた人の負け"];
    case "janken":
      if (!spec.config.oya) return null;
      return spec.config.rule === "win"
        ? ["親1人と、ほかの全員が一斉にジャンケン", "親に勝った人だけ残る。あいこと負けは抜ける", "最後の1人の勝ち、最初に抜けた人の負け"]
        : ["親1人と、ほかの全員が一斉にジャンケン", "親に負けた人だけ残る。あいこと勝ちは抜ける", "最後の1人の負け、最初に抜けた人の勝ち"];
    case "stack":
      return spec.config.mode === "team" && spec.config.race
        ? ["動くブロックをタップで落として、チームごとに積み上げる", "はみ出した分は削れて細くなる", "崩れたらそこまで。高く積んだチームの勝ち"]
        : null;
    case "umigame":
      return ["サイコロを最大3個まで振って進む。合計が8以上になったら失敗", "ほかのカメの上に乗ると、一緒に運んでもらえる", "巣に着いたとき一番上のカメがたまごをもらう。たまごが一番多い人の勝ち"];
    case "defuse":
      return ["1人ずつ違うヒントを口で伝え合って、4けたのコードを当てる", "3分たつか、3回まちがえると爆発", spec.config.mode === "team" ? "先に解除したチームの勝ち" : "成功なら全員の勝ち、失敗なら全員の負け"];
    case "hoi":
      return ["1人が指す人、ほかの全員が向く人。方向をこっそり選んで一斉に公開", "指と同じ方向を向いたらアウト。抜けずにそのまま続ける", `全員が${spec.config.laps}回ずつ指したら終わり。アウトが一番多い人の負け`];
    case "baba":
      return ["順番に、前の人の手札から1枚引く", "同じ数字の2枚は自動で捨てる", "最初にあがった人の勝ち、最後にジョーカーを持っていた人の負け"];
    case "doubt":
      return ["A→2→…→Kの順に、1〜4枚を裏向きで出す。ウソをついてもOK", "6秒以内に「ダウト！」と言える。ウソなら出した人、本当ならダウトした人が山を引き取る", "先に手札がなくなった人の勝ち。周数が終わったら、一番少ない人の勝ち"];
    case "daifugo": {
      const on = daifugoRulesOn(spec.config);
      return [
        "場より強いカードを、同じ枚数で出す。強さは 3＜4＜…＜K＜A＜2",
        "最初にあがった人の勝ち、最後の人の負け",
        on.length > 0 ? `今回のローカルルール：${on.map((k) => DAIFUGO_RULES[k].name).join("・")}` : "今回はローカルルールなし",
      ];
    }
    case "mahjong":
      return [
        "1枚引いて、いらない1枚を捨てる",
        `3枚組（同じ牌3枚か、同じ色の続き番号）を2つそろえたら上がり。上がれるときはボタンが光る${spec.config.riichi ? "。あと1枚のときは「リーチ」を宣言すると、上がったときの点が増える" : ""}`,
        "最後に一番点が多い人の勝ち、一番少ない人の負け",
      ];
    case "gocha":
      return ["バラバラの文字をタップして、ヒントに合う言葉に並べ替える", "後半は、いらない文字がまざったり、1文字抜いたりする問題になる", `正解で1点、一番早いと2点。${HIGH_SCORE(spec.config.mode)}`];
    case "moji2":
      return ["前の人の言葉の続きを言ってから、新しい言葉の頭の2文字を渡す", "例（都道府県）：「とう」→「きょう、なが」→「さき、ひろ」。2文字の言葉は使えない", `遅れたり間違えたりしたら脱落。${LAST_ONE(spec.config.mode)}`];
    case "taku2":
      return ["2択の問題に、1人ずつ6秒以内で答える", "正解した方は、次の問題にも残る", `間違いと時間切れは脱落。${LAST_ONE(spec.config.mode)}`];
    case "limit":
      return [`くじで決まった文字数で、${skSecs("limit", spec.config)}秒以内にしりとりを続ける`, "だれかが「言えた」か「アウト」を押して判定する", `言えなければ脱落。${LAST_ONE(spec.config.mode)}`];
    case "ghost":
      return ["おばけが目の前に来る前に、仲間はずれの2体をたたく", "たたけるのは1問に1回だけ", `正解で1点、一番早いと2点。${HIGH_SCORE(spec.config.mode)}`];
    case "kakehoi":
      return ["指す人と向く人が、方向をこっそり選んで同時に公開", "向く人は、向いた方向の点がもらえる。指と同じ方向だと、ためた点が全部0点に。指す人に点は入らない", spec.config.mode === "team" ? "点が高いチームの勝ち" : HIGH_SCORE("solo")];
    case "kakejan":
      return ["配られた3枚に好きな手を1枚足し、「強制あいこ」と合わせた5枚で5回勝負", "使ったカードは戻らない。相手の残りを読んで出す", spec.config.mode === "team" ? "多く勝ったチームの勝ち" : "組の中で一番多く勝った人の勝ち、少ない人の負け"];
    default:
      return null;
  }
}

function sentences(text: string): string[] {
  return text.match(/[^。]+。?/g) ?? [text];
}

export interface RuleSection {
  /** Which way of playing this is about, when a game has more than one. */
  label: string | null;
  lines: string[];
}

/** Rules for the game list, where no settings or players are chosen yet. Empty when a game has no text here. */
export function listRules(id: string): RuleSection[] {
  const first = (ONE_LOSS_DEFAULT as Record<string, boolean | undefined>)[id];
  const rules = gameRules(id);
  if (first === undefined) return rules;
  const where = id === "janken" ? "勝ち残りのとき" : rules.length > 1 ? "個人戦のとき" : "";
  return [
    ...rules,
    {
      label: `選べる終わり方${where && `（${where}）`}`,
      lines: [
        `${ENDINGS.oneLoss}：最初に負けた人が出たところで終わり。その人の負けで、ほかの全員の勝ち。${first ? "（最初の設定）" : ""}`,
        `${ENDINGS.toEnd}：上のルールのとおりに続ける。${first ? "" : "（最初の設定）"}`,
      ],
    },
  ];
}

function gameRules(id: string): RuleSection[] {
  const section = (label: string | null, text: string): RuleSection => ({ label, lines: sentences(text) });
  switch (id) {
    case "timing": {
      const how = "画面をタップしてスタート。目標タイムぴったりだと思ったら、もう一度タップしてストップ。";
      return [
        section("個人戦", how + "目標に一番近い人の勝ち、遠い人の負け。負ける人数は選べます。"),
        section("チーム戦", how + TIMING_TEAM_RULE),
      ];
    }
    case "shiritori":
      return [section("個人戦", shiritoriRules("solo")), section("チーム戦", shiritoriRules("team"))];
    case "pittari":
      return [section("全員で", pittariRules("solo")), section("チーム戦", pittariRules("team"))];
    case "defuse":
      return [section("全員で", defuseRules("solo")), section("チーム戦", defuseRules("team"))];
    case "stack":
      return [
        section("個人戦", stackRules({ mode: "solo" })),
        section("チーム戦（1つに交互）", stackRules({ mode: "team", race: false })),
        section("チーム戦（別々で高さ勝負）", stackRules({ mode: "team", race: true })),
      ];
    case "janken":
      return [
        section("負け残り", jankenRules({ rule: "lose" })),
        section("勝ち残り", jankenRules({ rule: "win" })),
        section("順位決め", jankenRules({ rule: "rank" })),
        section("親 対 全員（負け残り）", jankenRules({ rule: "lose", oya: true })),
        section("親 対 全員（勝ち残り）", jankenRules({ rule: "win", oya: true })),
      ];
    case "kuji":
      return [section(null, kujiRules(1, 1))];
    case "daifugo":
      return [section("基本", DAIFUGO_BASE), ...DAIFUGO_RULE_GROUPS.map(({ label, keys }) => ({ label: `選べるルール（${label}）`, lines: keys.map((k) => `${DAIFUGO_RULES[k].name}：${DAIFUGO_RULES[k].text}`) }))];
    case "traitor":
      return [section(null, RULES.traitor), { label: "ミッション", lines: MISSION_KINDS.map((k) => `${MISSIONS[k].name}：${MISSIONS[k].how[0]}`) }];
    case "mahjong":
      return [
        section(null, mahjongRules({ laps: 1, riichi: false, safe: true })),
        section("選べるルール（リーチ）", `${MAHJONG_OPTIONS.riichi.text}。${riichiStick}`),
      ];
    case "chinchiro":
      return [
        section(null, RULES.chinchiro),
        { label: "役（強い順）", lines: [...CHINCHIRO_HANDS.map((h) => `${h.name}（${h.rate}）：${h.how}`), CHINCHIRO_TIE] },
      ];
    case "umigame":
      return [section(null, umigameRules("short"))];
    case "warai":
    case "relay":
    case "approx":
    case "tilt":
    case "numtouch":
    case "ladder":
      return [section("個人戦", teamGameRules(id, "solo")), section("チーム戦", teamGameRules(id, "team"))];
    case "wordwolf":
      return [section("お題2つ", wolfRules(2)), section("お題3つ", wolfRules(3))];
    case "ngword":
      return [section("個人戦", ngRules("solo")), section("チーム戦（チームを公開）", ngRules("team")), section("チーム戦（チームは秘密）", ngRules("secret"))];
    case "gesture":
      return [section(null, RULES.gesture), section("個人戦", gestureScoreRule("solo")), section("チーム戦", gestureScoreRule("team"))];
    case "katakana":
      return [section(null, RULES.katakana), section("個人戦", katakanaScoreRule("solo")), section("チーム戦", katakanaScoreRule("team"))];
    case "hitokoto":
      return [section(null, RULES.hitokoto), section("個人戦", hitokotoScoreRule("solo")), section("チーム戦", hitokotoScoreRule("team"))];
    case "quiz":
    case "match":
    case "mash":
      return [section(null, RULES[id] + "個人戦は" + scoreRule("solo") + scoreRule("team"))];
    default: {
      if (isSkType(id)) return [section("遊び方", SK_RULES[id].how), section("個人戦", SK_RULES[id].solo), section("チーム戦", SK_RULES[id].team)];
      const text = (RULES as Record<string, string | undefined>)[id];
      return text ? [section(null, text)] : [];
    }
  }
}
