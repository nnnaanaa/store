// =====================================================================
// Interface Traffic (Simple Plus) の処理
//   サーバ・SWを選ぶ → CSVを読む → IF・期間を選ぶ → 集計とグラフを表示
//
// シンプル版に足した機能:
//   ① 期間の切り替え   ② きりのいい目盛り   ③ 集計（最新・平均・最大・欠測）
//   ④ 点にマウスを乗せると日時と値を表示
// =====================================================================

// JavaScript の基本（このファイルで使うもの）:
//   const 名前 = 値  … 名前を付けて値をしまう（あとから入れ直せない）。let は入れ直せる
//   function 名前() { … } … 処理をまとめて名前を付けたもの（関数）。名前() で呼ぶ
//   引数 => 値      … アロー関数。短く書く関数（例: n => n * 2 は「n を受け取って 2倍を返す」）
//   `…${値}…`        … テンプレート文字列。` ` で囲んだ文字の中に ${ } で値を埋め込める
//   条件 ? A : B     … 条件が正しければ A、違えば B
//   [ ]（配列）      … 値を順番に並べたもの。配列[0] が先頭（番号は 0 から）
//   null             … 「値がない（欠測）」を表す特別な値
//
// ===== 設定 =====
const CSV_DIR  = 'csv/';     // CSVの置き場所。この中にサーバ名のフォルダがあり、その中にSWごとのCSVがある
const ENCODING = 'utf-8';    // Shift_JIS のCSVなら 'shift_jis'
const PER_DAY  = 2;          // 1日の測定回数（期間 → 件数の計算に使う）
const UNIT     = 'MB';       // 値の単位（表示用）

// ===== 画面の部品（index.html の id で取り出す） =====
// document.getElementById('sw') … HTML の中から id="sw" の部品を探して取り出す
const swSelect     = document.getElementById('sw');
const ifaceSelect  = document.getElementById('iface');
const rangeSelect  = document.getElementById('range');
const msg          = document.getElementById('msg');
const chart        = document.getElementById('chart');

// ここまで実行できた = 対応ブラウザなので、「非対応」の表示を消す
// .remove() … その部品を画面から取り除く（古いブラウザでは JS がここまで動かないので、案内が残る）
document.getElementById('unsupported').remove();

// let … あとで CSV を読むたびに入れ直すので const ではなく let にする
//   rows[行][列] … 配列の中に配列が入っている形（行ごとに、セルの文字の配列）
let rows = [];             // CSVの2行目以降。rows[行][列] = セルの文字列

// ===== SWを選んだら: CSVを読んで、IFの選択肢を作る =====
// async function … 中で await（時間のかかる処理の終わりを待つ）を使える関数
async function loadCsv() {
  // typeof 名前 … 値の種類を文字で返す。ブラウザに TextDecoder がなければ 'undefined'
  if (typeof TextDecoder === 'undefined') {
    msg.textContent = 'このブラウザは非対応です。Microsoft Edge（新しい版）または Google Chrome で開いてください。';
    return;
  }
  // location.protocol … 開いているページのアドレスの先頭（'http:' や 'file:'）
  if (location.protocol === 'file:') {
    msg.textContent = 'HTMLを直接開いているためCSVを読めません。Tomcat経由（http://...）で開いてください。';
    return;
  }
  // try { … } catch (e) { … } … try の中でエラーが起きたら残りを飛ばして catch に移る（画面が止まらない）
  try {
    // 読むファイルの場所を組み立てる（例: csv/server01/server01_sw01.csv）
    //   選択肢の値は「サーバ名/ファイル名」。/ で分けて、それぞれを encodeURIComponent で
    //   URL用に変換してからつなぎ直す（名前に空白・日本語・記号が入っていても正しいURLにするため）
    //   'server01/server01_sw01.csv'.split('/') → ['server01', 'server01_sw01.csv']（/ で分けた配列）
    //   .map(encodeURIComponent) → それぞれを変換した配列。.join('/') → / でつないだ文字に戻す
    const url = CSV_DIR + swSelect.value.split('/').map(encodeURIComponent).join('/');
    // fetch(場所, 設定) … サーバーからファイルを取ってくる。await で届くまで待つ
    const res = await fetch(url, { cache: 'no-store' });  // 毎日更新されるのでキャッシュしない
    // res.ok … 取れたら true。取れなかった（404 など）ら throw でエラーを起こし、catch に移る
    if (!res.ok) throw new Error('CSVがありません: ' + url + '（HTTP ' + res.status + '）');
    // いったんバイト列（arrayBuffer）で受け取り、TextDecoder で指定の文字コードの文字列にする
    //   （res.text() だと UTF-8 固定になり、Shift_JIS の CSV が文字化けするため）
    const text = new TextDecoder(ENCODING).decode(await res.arrayBuffer());

    // .trim() … 前後の空白・改行を取る（最後の空行を除く）
    // .split(/\r?\n/) … 改行で分けて配列にする（/…/ は正規表現。\r\n と \n のどちらの改行でも分ける）
    const lines = text.trim().split(/\r?\n/);       // 行に分ける
    const header = lines[0].split(',');             // 1行目: 日時,IF名,IF名,...
    // lines.slice(1) … 2行目以降（1行目はヘッダー）。.map(line => …) … 各行を , で分けた配列に変える
    rows = lines.slice(1).map(line => line.split(','));

    // IFの選択肢を作り直す。SWを切り替えても、同じ列番号のIFを選んだままにする
    // 作り直す前に、今選んでいる列番号を覚えておく（作り直すと先頭に戻ってしまうため）
    const keep = ifaceSelect.value;
    // header.slice(1) … 1列目（日時）を除いたIF名の配列
    // .map((name, i) => …) … name は IF名、i は 0 から数えた番号。日時の列の分 +1 して列番号にする
    // .join('') … '<option…>' の配列を1つの文字につなぐ。innerHTML に入れると選択肢になる
    ifaceSelect.innerHTML = header.slice(1)
      .map((name, i) => `<option value="${i + 1}">${name}</option>`).join('');
    // keep && … … keep が空でなく、かつ（&&）その列が新しいCSVにもあれば、選び直す
    //   Number(…) … 文字の '3' を数の 3 にする
    if (keep && Number(keep) < header.length) ifaceSelect.value = keep;

    draw();
  } catch (e) {
    msg.textContent = 'エラー: ' + e.message;
  }
}

// ===== セルの文字 → 数値。'Nothing'・空欄・数値でない文字は null（欠測） =====
function toNumber(cell) {
  // cell === undefined … 列が足りない行ではそのセルがなく、undefined（値が決まっていない）になる
  // || は「または」。=== は「完全に等しい」
  if (cell === undefined || cell.trim() === '') return null;   // 空欄（Number('') は 0 になるので先に除く）
  const n = Number(cell);                                       // 'Nothing' は NaN になる
  // isNaN(n) … n が NaN（Not a Number = 数ではない）なら true
  return isNaN(n) ? null : n;
}

// ===== ② 目盛りの間隔を「きりのいい数」にする =====
//   例: 最大 1116 → 間隔 200（目盛り 0, 200, 400, ..., 1200）
function niceStep(max) {
  const rough = max / 5;                                  // 5段くらいにしたい
  // Math.log10(rough) … 10 の何乗か（223 → 2.34…）。Math.floor で切り捨て（2）。Math.pow(10, 2) = 100
  const digit = Math.pow(10, Math.floor(Math.log10(rough)));  // 桁: 1, 10, 100, ...
  // 桁 × 1, 2, 5, 10 の中から、rough 以上で一番小さいものを選ぶ
  //   [100, 200, 500, 1000] を作り、.find で rough 以上の最初の1つを選ぶ
  const step = [1, 2, 5, 10].map(m => m * digit).find(s => s >= rough);
  return Math.max(1, step);   // 通信量は整数なので、0.2 のような小数の目盛りにはしない
}

// ===== ③ 集計（null は除いて計算する。0 として数えると平均が下がってしまう） =====
function summarize(values) {
  // .filter(v => v !== null) … null でないものだけを残した新しい配列（!== は「等しくない」）
  const nums = values.filter(v => v !== null);
  let latest = null;                                      // 後ろから見て最初の値
  //   i を最後の番号から 0 まで 1 ずつ減らし（i--）、最初に見つかった値で break（ループを抜ける）
  for (let i = values.length - 1; i >= 0; i--) {
    if (values[i] !== null) { latest = values[i]; break; }
  }
  return {
    latest: latest,
    // .reduce((a, b) => a + b, 0) … 0 から始めて値を1つずつ足した合計
    // Math.max(...nums) … 「...」で配列をばらして渡す（Math.max(1, 5, 3) と同じ）
    avg: nums.length > 0 ? nums.reduce((a, b) => a + b, 0) / nums.length : null,
    max: nums.length > 0 ? Math.max(...nums) : null,
    missing: values.length - nums.length,
  };
}

// 数値を表示用の文字にする（null は「-」）
function fmt(v) {
  // Math.round … 四捨五入。toLocaleString … 1234 → '1,234' のように桁区切りを付ける
  return v === null ? '-' : Math.round(v).toLocaleString() + ' ' + UNIT;
}

// ===== 選んだIF・期間で、集計とグラフを表示する =====
function draw() {
  // 選択肢の値は文字（'3'）なので、Number で数にして列番号にする
  const col = Number(ifaceSelect.value);
  const days = Number(rangeSelect.value);
  // ① 期間: 1日 PER_DAY 回なので、日数 × PER_DAY 件を最新から取る（0 は全期間）
  //   rows.slice(-件数) … 後ろから（最新から）その件数を取り出す。days が 0（全期間）なら全部
  const recent = days > 0 ? rows.slice(-days * PER_DAY) : rows;
  // 各行の col 列目のセルを数値（または null）にした配列
  const values = recent.map(r => toNumber(r[col]));
  // 各行の 0列目（日時の文字）の配列
  const labels = recent.map(r => r[0]);
  const last = labels.length > 0 ? labels[labels.length - 1] : '';

  // ③ 集計を表示
  const s = summarize(values);
  document.getElementById('statLatest').textContent = fmt(s.latest);
  document.getElementById('statAvg').textContent = fmt(s.avg);
  document.getElementById('statMax').textContent = fmt(s.max);
  document.getElementById('statMissing').textContent = s.missing + ' 件';

  // 値 → 座標 の変換（SVGは下に行くほど y が大きいので、引き算で上下を逆にする）
  const W = 900, H = 360, LEFT = 70, RIGHT = 20, BOTTOM = 30, TOP = 25;
  const step = niceStep(Math.max(1, s.max === null ? 0 : s.max));
  //   Math.ceil … 切り上げ。最大値を目盛りの間隔で割って切り上げ、間隔を掛けると「一番上の目盛り」になる
  const top = Math.ceil(Math.max(1, s.max === null ? 0 : s.max) / step) * step;  // 一番上の目盛り
  // x(i) … i 番目の点の横位置。y(v) … 値 v の縦位置（SVG は下ほど y が大きいので、下端から引き算）
  const x = i => LEFT + i * (W - LEFT - RIGHT) / Math.max(1, values.length - 1);
  const y = v => H - BOTTOM - v / top * (H - BOTTOM - TOP);

  // svg … グラフの中身の文字。図形を1つ作るたびに += で後ろに付け足していき、最後にまとめて入れる
  let svg = '';

  // ② 目盛り（横線と数字）
  //   t を 0 から step ずつ増やし（t += step）、一番上の目盛りまで繰り返す
  for (let t = 0; t <= top; t += step) {
    svg += `<line class="${t === 0 ? 'axis' : 'grid'}" x1="${LEFT}" y1="${y(t)}" x2="${W - RIGHT}" y2="${y(t)}"/>`;
    svg += `<text x="${LEFT - 6}" y="${y(t) + 4}" text-anchor="end">${t.toLocaleString()}</text>`;
  }

  // X軸: 先頭・真ん中・最後の日時だけ出す
  if (labels.length > 0) {
    const mid = Math.floor((labels.length - 1) / 2);
    svg += `<text x="${x(0)}" y="${H - 8}">${labels[0]}</text>`;
    if (labels.length > 2) svg += `<text x="${x(mid)}" y="${H - 8}" text-anchor="middle">${labels[mid]}</text>`;
    svg += `<text x="${x(labels.length - 1)}" y="${H - 8}" text-anchor="end">${last}</text>`;
  }

  // 線: 'M'で筆を置き、'L'で線を引く。欠測(null)で筆を上げる → 線が途切れる
  // d … 線の形を表す文字（'M10,20 L30,40 …'）。penDown … 直前に点を描いたか（筆を付けているか）
  let d = '', penDown = false;
  // .forEach((v, i) => { … }) … 配列の中身を1つずつ v、番号を i として受け取り、繰り返す
  values.forEach((v, i) => {
    if (v === null) { penDown = false; return; }
    d += (penDown ? 'L' : 'M') + x(i) + ',' + y(v) + ' ';
    penDown = true;
  });
  svg += `<path class="line" d="${d}"/>`;

  // ④ 点: <title> を入れておくと、マウスを乗せたときにブラウザが文字を表示してくれる
  values.forEach((v, i) => {
    if (v === null) return;
    svg += `<circle class="point" cx="${x(i)}" cy="${y(v)}" r="4"><title>${labels[i]}  ${fmt(v)}</title></circle>`;
  });

  chart.innerHTML = svg;
  msg.textContent = `${labels.length}件を表示 / 最新: ${last || 'なし'}` +
    (s.max === null ? '（このIFは期間内にデータがありません）' : '');
}

// ===== 起動 =====
// 部品.addEventListener('change', 関数) … 選択が変わったときに、その関数を呼んでもらう
//   （'click' はクリックしたとき）。関数名だけを渡す（loadCsv() と書くと、その場で呼んでしまう）
swSelect.addEventListener('change', loadCsv);
ifaceSelect.addEventListener('change', draw);
rangeSelect.addEventListener('change', draw);    // 期間を変えてもCSVは読み直さない
loadCsv();
