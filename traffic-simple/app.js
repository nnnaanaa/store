// =====================================================================
// IF通信量（シンプル版）の処理
//   サーバを選ぶ → CSVを読む → IFを選ぶ → 折れ線グラフを描く
// =====================================================================

// ===== 設定 =====
const CSV_DIR  = 'csv/';        // CSVの置き場所。この中にサーバ名のフォルダがある
const CSV_FILE = 'traffic.csv'; // サーバのフォルダの中のCSVのファイル名（読むのは csv/サーバ名/traffic.csv）
const ENCODING = 'utf-8';    // Shift_JIS のCSVなら 'shift_jis'
const SHOW     = 60;         // グラフに出す件数（最新から。1日2回なので60件 = 30日）

// ===== 画面の部品（index.html の id で取り出す） =====
const serverSelect = document.getElementById('server');
const ifaceSelect  = document.getElementById('iface');
const msg          = document.getElementById('msg');
const chart        = document.getElementById('chart');

// ここまで実行できた = 対応ブラウザなので、「非対応」の表示を消す
document.getElementById('unsupported').remove();

let rows = [];             // CSVの2行目以降。rows[行][列] = セルの文字列

// ===== サーバを選んだら: CSVを読んで、IFの選択肢を作る =====
async function loadServer() {
  if (typeof TextDecoder === 'undefined') {
    // 旧 Edge（EdgeHTML 18 以前）など。CSVを文字に変換する機能がない
    msg.textContent = 'このブラウザは非対応です。Microsoft Edge（新しい版）または Google Chrome で開いてください。';
    return;
  }
  if (location.protocol === 'file:') {
    msg.textContent = 'HTMLを直接開いているためCSVを読めません。Tomcat経由（http://...）で開いてください。';
    return;
  }
  try {
    // 読むファイルの場所を組み立てる（例: csv/server01/traffic.csv）
    // encodeURIComponent … サーバ名に空白・日本語・記号が入っていても正しいURLにする
    const url = CSV_DIR + encodeURIComponent(serverSelect.value) + '/' + CSV_FILE;
    const res = await fetch(url, { cache: 'no-store' });  // 毎日更新されるのでキャッシュしない
    if (!res.ok) throw new Error('CSVがありません: ' + url + '（HTTP ' + res.status + '）');
    const text = new TextDecoder(ENCODING).decode(await res.arrayBuffer());

    const lines = text.trim().split(/\r?\n/);       // 行に分ける
    const header = lines[0].split(',');             // 1行目: 日時,IF名,IF名,...
    rows = lines.slice(1).map(line => line.split(','));

    // IFの選択肢（列番号を value にする。0列目は日時なので1から）
    ifaceSelect.innerHTML = header.slice(1)
      .map((name, i) => `<option value="${i + 1}">${name}</option>`).join('');
    draw();
  } catch (e) {
    msg.textContent = 'エラー: ' + e.message;
  }
}

// ===== セルの文字 → 数値。'Nothing'・空欄・数値でない文字は null（欠測） =====
function toNumber(cell) {
  if (cell === undefined || cell.trim() === '') return null;   // 空欄（Number('') は 0 になるので先に除く）
  const n = Number(cell);                                       // 'Nothing' は NaN になる
  return isNaN(n) ? null : n;
}

// ===== 選んだIFを折れ線グラフにする =====
function draw() {
  const col = Number(ifaceSelect.value);
  const recent = rows.slice(-SHOW);
  const values = recent.map(r => toNumber(r[col]));
  const labels = recent.map(r => r[0]);
  const first = labels.length > 0 ? labels[0] : '';
  const last = labels.length > 0 ? labels[labels.length - 1] : '';

  // 値 → 座標 の変換（SVGは下に行くほど y が大きいので、引き算で上下を逆にする）
  const W = 900, H = 360, LEFT = 70, BOTTOM = 30, TOP = 25;
  const max = Math.max(1, ...values.filter(v => v !== null));
  const x = i => LEFT + i * (W - LEFT - 20) / Math.max(1, values.length - 1);
  const y = v => H - BOTTOM - v / max * (H - BOTTOM - TOP);

  // 線: 'M'で筆を置き、'L'で線を引く。欠測(null)で筆を上げる → 線が途切れる
  let d = '', penDown = false;
  values.forEach((v, i) => {
    if (v === null) { penDown = false; return; }
    d += (penDown ? 'L' : 'M') + x(i) + ',' + y(v) + ' ';
    penDown = true;
  });

  // SVGの中身を文字列で組み立てて入れる（色や太さは style.css の class で決める）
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
serverSelect.addEventListener('change', loadServer);
ifaceSelect.addEventListener('change', draw);
loadServer();
