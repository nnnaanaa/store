// =====================================================================
// IF通信量（シンプル＋2版）の処理
//   サーバを選ぶ → CSVを読む → IF・比較IF・期間を選ぶ → 集計とグラフを表示
//
// シンプル＋版からさらに足した機能:
//   ⑤ 比較するIFを選ぶと、2本目の線を重ねる
//   ⑥ 平均線（点線）を表示（チェックで切り替え）
//   ⑦ 欠測した時点に、グラフの下へ短い縦線の印を付ける
//   ⑧ 再読み込みボタン（選択はそのまま、CSVだけ読み直す）と読み込み時刻の表示
// =====================================================================

// ===== 設定 =====
const CSV_DIR  = 'csv/';        // CSVの置き場所。この中にサーバ名のフォルダがある
const CSV_FILE = 'traffic.csv'; // サーバのフォルダの中のCSVのファイル名（読むのは csv/サーバ名/traffic.csv）
const ENCODING = 'utf-8';    // Shift_JIS のCSVなら 'shift_jis'
const PER_DAY  = 2;          // 1日の測定回数（期間 → 件数の計算に使う）
const UNIT     = 'MB';       // 値の単位（表示用）

// ===== 画面の部品（index.html の id で取り出す） =====
const serverSelect  = document.getElementById('server');
const ifaceSelect   = document.getElementById('iface');
const compareSelect = document.getElementById('compare');
const rangeSelect   = document.getElementById('range');
const showAvgCheck  = document.getElementById('showAvg');
const reloadButton  = document.getElementById('reload');
const msg           = document.getElementById('msg');
const chart         = document.getElementById('chart');

// ここまで実行できた = 対応ブラウザなので、「非対応」の表示を消す
document.getElementById('unsupported').remove();

let rows = [];             // CSVの2行目以降。rows[行][列] = セルの文字列
let loadedAt = '';         // ⑧ 最後にCSVを読み込んだ時刻（表示用）

// ===== サーバを選んだら（または再読み込み）: CSVを読んで、IFの選択肢を作る =====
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
    loadedAt = new Date().toLocaleTimeString();

    // IFの選択肢を作り直す。今選んでいる列番号は残す
    const options = header.slice(1).map((name, i) => `<option value="${i + 1}">${name}</option>`).join('');
    const keepMain = ifaceSelect.value;
    const keepSub = compareSelect.value;
    ifaceSelect.innerHTML = options;
    compareSelect.innerHTML = '<option value="0">なし</option>' + options;   // ⑤ 先頭は「なし」（値 0）
    if (keepMain && Number(keepMain) < header.length) ifaceSelect.value = keepMain;
    if (keepSub && Number(keepSub) < header.length) compareSelect.value = keepSub;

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

// ===== 目盛りの間隔を「きりのいい数」にする（例: 最大 1116 → 200） =====
function niceStep(max) {
  const rough = max / 5;                                       // 5段くらいにしたい
  const digit = Math.pow(10, Math.floor(Math.log10(rough)));   // 桁: 1, 10, 100, ...
  const step = [1, 2, 5, 10].map(m => m * digit).find(s => s >= rough);
  return Math.max(1, step);   // 通信量は整数なので、0.2 のような小数の目盛りにはしない
}

// ===== 集計（null は除いて計算する。0 として数えると平均が下がってしまう） =====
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

// 集計の表の1行に値を入れる（row = <tr>、行の中の class で場所を探す）
function fillRow(row, name, s) {
  row.querySelector('.name').textContent = name;
  row.querySelector('.latest').textContent = fmt(s.latest);
  row.querySelector('.avg').textContent = fmt(s.avg);
  row.querySelector('.max').textContent = fmt(s.max);
  row.querySelector('.missing').textContent = s.missing + ' 件';
}

// ===== 選んだIF・比較IF・期間で、集計とグラフを表示する =====
function draw() {
  const days = Number(rangeSelect.value);
  // 期間: 1日 PER_DAY 回なので、日数 × PER_DAY 件を最新から取る（0 は全期間）
  const recent = days > 0 ? rows.slice(-days * PER_DAY) : rows;
  const labels = recent.map(r => r[0]);
  const last = labels.length > 0 ? labels[labels.length - 1] : '';

  // 描く線の一覧。kind は CSS の class（main = 青、sub = オレンジ）
  const series = [{ col: Number(ifaceSelect.value), kind: 'main' }];
  if (Number(compareSelect.value) > 0) {                 // ⑤ 比較IFが「なし」以外なら2本目を足す
    series.push({ col: Number(compareSelect.value), kind: 'sub' });
  }
  series.forEach(s => {
    s.name = ifaceSelect.options[s.col - 1].text;        // IF名（選択肢の表示文字）
    s.values = recent.map(r => toNumber(r[s.col]));
    s.stats = summarize(s.values);
  });

  // 集計の表: 1行目は選んだIF、2行目は比較IF（なければ隠す）
  fillRow(document.getElementById('rowMain'), series[0].name, series[0].stats);
  const rowSub = document.getElementById('rowSub');
  rowSub.hidden = series.length < 2;
  if (series.length > 1) fillRow(rowSub, series[1].name, series[1].stats);

  // 値 → 座標 の変換。縦の大きさは、全部の線の最大値に合わせる
  const W = 900, H = 380, LEFT = 70, RIGHT = 20, BOTTOM = 50, TOP = 25;
  const maxAll = Math.max(1, ...series.map(s => s.stats.max === null ? 0 : s.stats.max));
  const step = niceStep(maxAll);
  const top = Math.ceil(maxAll / step) * step;           // 一番上の目盛り
  const n = labels.length;
  const x = i => LEFT + i * (W - LEFT - RIGHT) / Math.max(1, n - 1);
  const y = v => H - BOTTOM - v / top * (H - BOTTOM - TOP);
  const baseY = y(0);                                    // 0 の線の高さ

  let svg = '';

  // 目盛り（横線と数字）
  for (let t = 0; t <= top; t += step) {
    svg += `<line class="${t === 0 ? 'axis' : 'grid'}" x1="${LEFT}" y1="${y(t)}" x2="${W - RIGHT}" y2="${y(t)}"/>`;
    svg += `<text x="${LEFT - 6}" y="${y(t) + 4}" text-anchor="end">${t.toLocaleString()}</text>`;
  }

  // X軸: 先頭・真ん中・最後の日時だけ出す
  if (n > 0) {
    const mid = Math.floor((n - 1) / 2);
    svg += `<text x="${x(0)}" y="${H - 8}">${labels[0]}</text>`;
    if (n > 2) svg += `<text x="${x(mid)}" y="${H - 8}" text-anchor="middle">${labels[mid]}</text>`;
    svg += `<text x="${x(n - 1)}" y="${H - 8}" text-anchor="end">${last}</text>`;
  }

  series.forEach((s, k) => {
    // ⑦ 欠測の印: 0 の線の下に短い縦線。線ごとに少し下にずらして重ならないようにする
    const markTop = baseY + 6 + k * 10;
    s.values.forEach((v, i) => {
      if (v === null) {
        svg += `<line class="missing-mark ${s.kind}" x1="${x(i)}" y1="${markTop}" x2="${x(i)}" y2="${markTop + 6}"/>`;
      }
    });

    // ⑥ 平均線（点線）と「平均」の文字
    if (showAvgCheck.checked && s.stats.avg !== null) {
      const ay = y(s.stats.avg);
      svg += `<line class="avg-line ${s.kind}" x1="${LEFT}" y1="${ay}" x2="${W - RIGHT}" y2="${ay}"/>`;
      svg += `<text class="avg-label ${s.kind}" x="${W - RIGHT - 4}" y="${ay - 4}" text-anchor="end">平均 ${fmt(s.stats.avg)}</text>`;
    }

    // 線: 'M'で筆を置き、'L'で線を引く。欠測(null)で筆を上げる → 線が途切れる
    let d = '', penDown = false;
    s.values.forEach((v, i) => {
      if (v === null) { penDown = false; return; }
      d += (penDown ? 'L' : 'M') + x(i) + ',' + y(v) + ' ';
      penDown = true;
    });
    svg += `<path class="line ${s.kind}" d="${d}"/>`;
  });

  // 点は全部の線のあとに描く（後に描いたものが上に重なり、マウスに反応しやすい）
  series.forEach(s => {
    s.values.forEach((v, i) => {
      if (v === null) return;
      svg += `<circle class="point ${s.kind}" cx="${x(i)}" cy="${y(v)}" r="4"><title>${s.name}  ${labels[i]}  ${fmt(v)}</title></circle>`;
    });
  });

  chart.innerHTML = svg;

  const empty = series.filter(s => s.stats.max === null).map(s => s.name);
  msg.textContent = `${n}件を表示 / 最新: ${last || 'なし'} / 読み込み: ${loadedAt}` +
    (empty.length > 0 ? `（${empty.join('・')} は期間内にデータがありません）` : '');
}

// ===== 起動 =====
serverSelect.addEventListener('change', loadServer);
reloadButton.addEventListener('click', loadServer);   // ⑧ 選択はそのまま、CSVだけ読み直す
ifaceSelect.addEventListener('change', draw);         // 以下はCSVを読み直さず、描き直すだけ
compareSelect.addEventListener('change', draw);
rangeSelect.addEventListener('change', draw);
showAvgCheck.addEventListener('change', draw);
loadServer();
