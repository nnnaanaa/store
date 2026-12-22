// =====================================================================
// Interface Traffic (Simple) の処理
//   サーバ・SWを選ぶ → CSVを読む → IFを選ぶ → 折れ線グラフを描く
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
const SHOW     = 60;         // グラフに出す件数（最新から。1日2回なので60件 = 30日）

// ===== 画面の部品（index.html の id で取り出す） =====
// document.getElementById('sw') … HTML の中から id="sw" の部品を探して取り出す
const swSelect     = document.getElementById('sw');
const ifaceSelect  = document.getElementById('iface');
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
    // 旧 Edge（EdgeHTML 18 以前）など。CSVを文字に変換する機能がない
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

    // IFの選択肢（列番号を value にする。0列目は日時なので1から）
    // header.slice(1) … 1列目（日時）を除いたIF名の配列
    // .map((name, i) => …) … name は IF名、i は 0 から数えた番号。日時の列の分 +1 して列番号にする
    // .join('') … '<option…>' の配列を1つの文字につなぐ。innerHTML に入れると選択肢になる
    ifaceSelect.innerHTML = header.slice(1)
      .map((name, i) => `<option value="${i + 1}">${name}</option>`).join('');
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

// ===== 選んだIFを折れ線グラフにする =====
function draw() {
  // 選択肢の値は文字（'3'）なので、Number で数にして列番号にする
  const col = Number(ifaceSelect.value);
  // slice(-SHOW) … マイナスは「後ろから数えて」。最後の SHOW 件（最新の60件）を取り出す
  const recent = rows.slice(-SHOW);
  // 各行の col 列目のセルを数値（または null）にした配列
  const values = recent.map(r => toNumber(r[col]));
  // 各行の 0列目（日時の文字）の配列
  const labels = recent.map(r => r[0]);
  const first = labels.length > 0 ? labels[0] : '';
  const last = labels.length > 0 ? labels[labels.length - 1] : '';

  // 値 → 座標 の変換（SVGは下に行くほど y が大きいので、引き算で上下を逆にする）
  const W = 900, H = 360, LEFT = 70, BOTTOM = 30, TOP = 25;
  //   null を除いた値の最大。値がなくても 1 以上にして、0 で割り算しないようにする
  const max = Math.max(1, ...values.filter(v => v !== null));
  // x(i) … i 番目の点の横位置。y(v) … 値 v の縦位置（SVG は下ほど y が大きいので、下端から引き算）
  const x = i => LEFT + i * (W - LEFT - 20) / Math.max(1, values.length - 1);
  const y = v => H - BOTTOM - v / max * (H - BOTTOM - TOP);

  // 線: 'M'で筆を置き、'L'で線を引く。欠測(null)で筆を上げる → 線が途切れる
  // d … 線の形を表す文字（'M10,20 L30,40 …'）。penDown … 直前に点を描いたか（筆を付けているか）
  let d = '', penDown = false;
  // .forEach((v, i) => { … }) … 配列の中身を1つずつ v、番号を i として受け取り、繰り返す
  values.forEach((v, i) => {
    if (v === null) { penDown = false; return; }
    d += (penDown ? 'L' : 'M') + x(i) + ',' + y(v) + ' ';
    penDown = true;
  });

  // SVGの中身を文字列で組み立てて入れる（色や太さは style.css の class で決める）
  // 中身を文字列で組み立てて innerHTML に入れると、SVG の図形として描かれる
  chart.innerHTML = `
    <line class="axis" x1="${LEFT}" y1="${y(0)}" x2="${W - 20}" y2="${y(0)}"/>
    <line class="grid" x1="${LEFT}" y1="${y(max)}" x2="${W - 20}" y2="${y(max)}"/>
    <text x="${LEFT - 6}" y="${y(0)}" text-anchor="end">0</text>
    <text x="${LEFT - 6}" y="${y(max) + 4}" text-anchor="end">${max}</text>
    <text x="${LEFT}" y="${H - 8}">${first}</text>
    <text x="${W - 20}" y="${H - 8}" text-anchor="end">${last}</text>
    <path class="line" d="${d}"/>`;

  const missing = values.filter(v => v === null).length;
  msg.textContent = `${labels.length}件を表示（欠測 ${missing}件）/ 最新: ${last || 'なし'}`;
}

// ===== 起動 =====
// 部品.addEventListener('change', 関数) … 選択が変わったときに、その関数を呼んでもらう
//   （'click' はクリックしたとき）。関数名だけを渡す（loadCsv() と書くと、その場で呼んでしまう）
swSelect.addEventListener('change', loadCsv);
ifaceSelect.addEventListener('change', draw);
loadCsv();
