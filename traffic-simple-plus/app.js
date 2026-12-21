// =====================================================================
// IF通信量（シンプル＋版）の処理
//   サーバを選ぶ → CSVを読む → IF・期間を選ぶ → 集計とグラフを表示
//
// シンプル版に足した機能:
//   ① 期間の切り替え   ② きりのいい目盛り   ③ 集計（最新・平均・最大・欠測）
//   ④ 点にマウスを乗せると日時と値を表示
// =====================================================================

// ===== 設定 =====
const CSV_DIR  = 'csv/';        // CSVの置き場所。この中にサーバ名のフォルダがある
const CSV_FILE = 'traffic.csv'; // サーバのフォルダの中のCSVのファイル名（読むのは csv/サーバ名/traffic.csv）
const ENCODING = 'utf-8';    // Shift_JIS のCSVなら 'shift_jis'
const PER_DAY  = 2;          // 1日の測定回数（期間 → 件数の計算に使う）
const UNIT     = 'MB';       // 値の単位（表示用）

// ===== 画面の部品（index.html の id で取り出す） =====
const serverSelect = document.getElementById('server');
const ifaceSelect  = document.getElementById('iface');
const rangeSelect  = document.getElementById('range');
const msg          = document.getElementById('msg');
const chart        = document.getElementById('chart');

// ここまで実行できた = 対応ブラウザなので、「非対応」の表示を消す
document.getElementById('unsupported').remove();

let rows = [];             // CSVの2行目以降。rows[行][列] = セルの文字列

// ===== サーバを選んだら: CSVを読んで、IFの選択肢を作る =====
async function loadServer() {
  if (typeof TextDecoder === 'undefined') {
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

    // IFの選択肢を作り直す。サーバを切り替えても、同じ列番号のIFを選んだままにする
    const keep = ifaceSelect.value;
    ifaceSelect.innerHTML = header.slice(1)
      .map((name, i) => `<option value="${i + 1}">${name}</option>`).join('');
    if (keep && Number(keep) < header.length) ifaceSelect.value = keep;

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

// ===== ② 目盛りの間隔を「きりのいい数」にする =====
//   例: 最大 1116 → 間隔 200（目盛り 0, 200, 400, ..., 1200）
function niceStep(max) {
  const rough = max / 5;                                  // 5段くらいにしたい
  const digit = Math.pow(10, Math.floor(Math.log10(rough)));  // 桁: 1, 10, 100, ...
  // 桁 × 1, 2, 5, 10 の中から、rough 以上で一番小さいものを選ぶ
  const step = [1, 2, 5, 10].map(m => m * digit).find(s => s >= rough);
  return Math.max(1, step);   // 通信量は整数なので、0.2 のような小数の目盛りにはしない
}

// ===== ③ 集計（null は除いて計算する。0 として数えると平均が下がってしまう） =====
function summarize(values) {
  const nums = values.filter(v => v !== null);
  let latest = null;                                      // 後ろから見て最初の値
  for (let i = values.length - 1; i >= 0; i--) {
    if (values[i] !== null) { latest = values[i]; break; }
  }
  return {
    latest: latest,
    avg: nums.length > 0 ? nums.reduce((a, b) => a + b, 0) / nums.length : null,
    max: nums.length > 0 ? Math.max(...nums) : null,
    missing: values.length - nums.length,
  };
}

// 数値を表示用の文字にする（null は「-」）
function fmt(v) {
  return v === null ? '-' : Math.round(v).toLocaleString() + ' ' + UNIT;
}

// ===== 選んだIF・期間で、集計とグラフを表示する =====
function draw() {
  const col = Number(ifaceSelect.value);
  const days = Number(rangeSelect.value);
  // ① 期間: 1日 PER_DAY 回なので、日数 × PER_DAY 件を最新から取る（0 は全期間）
  const recent = days > 0 ? rows.slice(-days * PER_DAY) : rows;
  const values = recent.map(r => toNumber(r[col]));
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
  const top = Math.ceil(Math.max(1, s.max === null ? 0 : s.max) / step) * step;  // 一番上の目盛り
  const x = i => LEFT + i * (W - LEFT - RIGHT) / Math.max(1, values.length - 1);
  const y = v => H - BOTTOM - v / top * (H - BOTTOM - TOP);

  let svg = '';

  // ② 目盛り（横線と数字）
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
  let d = '', penDown = false;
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
serverSelect.addEventListener('change', loadServer);
ifaceSelect.addEventListener('change', draw);
rangeSelect.addEventListener('change', draw);    // 期間を変えてもCSVは読み直さない
loadServer();
