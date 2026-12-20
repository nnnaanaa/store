// =====================================================================
// 画面の制御（完成版 index.html 用）
//
// 処理の流れ:
//   起動 → 機器ボタンを作る → 機器1を読み込む → 期間・初期IFを決める → render()
//   ボタン・日付・チェックボックスが変わる → 状態(state)を書き換える → render()
//
// 「状態を書き換えて render() で全部描き直す」という形にしておくと、
// どこを変えても画面がずれないので、仕組みを追いやすい。
// =====================================================================

import { CONFIG } from './config.js';
import { loadDevice } from './csv.js';
import { summarize, seriesOf } from './stats.js';
import { drawLineChart } from './chart-view.js';

const $ = id => document.getElementById(id);

// ---------------------------------------------------------------------
// 画面の状態（ここを見れば今何が表示されているか分かる）
// ---------------------------------------------------------------------
const state = {
  device: null,          // 表示中の機器（CONFIG.devices の1つ）
  data: null,            // loadDevice() の結果 { interfaces, rows }
  from: '',              // 期間（'YYYY-MM-DD'）
  to: '',
  // 選択中のIF: IF番号 → 色番号(1〜8)
  //   色を「選んだ順」ではなく「IFに固定」で持つことで、
  //   他のIFを外しても残ったIFの色が変わらないようにしている
  selected: new Map(),
};

// ---------------------------------------------------------------------
// 日付の小道具
// ---------------------------------------------------------------------
// Date → 'YYYY-MM-DD'（<input type="date"> の値の形式）
function toYmd(date) {
  const p = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

// 期間内の行だけを返す
function rowsInRange() {
  return state.data.rows.filter(r => {
    const d = toYmd(r.time);
    return d >= state.from && d <= state.to;   // 'YYYY-MM-DD' は文字列のまま大小比較できる
  });
}

// ---------------------------------------------------------------------
// 色の割り当て: 使われていない一番小さい色番号を返す（全部使用中なら null）
// ---------------------------------------------------------------------
function freeColorSlot() {
  const used = new Set(state.selected.values());
  for (let slot = 1; slot <= CONFIG.maxSeries; slot++) {
    if (!used.has(slot)) return slot;
  }
  return null;
}

// ---------------------------------------------------------------------
// 機器を切り替える（CSVを読み込む）
// ---------------------------------------------------------------------
async function selectDevice(device, { keepRange = false } = {}) {
  state.device = device;
  setStatus(`${device.label} を読み込み中…`);
  renderDeviceTabs();

  try {
    state.data = await loadDevice(device);
  } catch (e) {
    state.data = null;
    setStatus(e.message, true);
    return;
  }

  const rows = state.data.rows;
  if (rows.length === 0) {
    setStatus(`${device.label}: データ行がありません（日時の形式や CONFIG.timeColumn を確認）`, true);
    return;
  }

  // 日付入力の選べる範囲 = データがある範囲
  const first = toYmd(rows[0].time);
  const last = toYmd(rows[rows.length - 1].time);
  $('dateFrom').min = $('dateTo').min = first;
  $('dateFrom').max = $('dateTo').max = last;

  // 期間の初期値: 最新から CONFIG.defaultDays 日分
  if (!keepRange || !state.from) {
    const start = new Date(rows[rows.length - 1].time);
    start.setDate(start.getDate() - (CONFIG.defaultDays - 1));
    state.from = toYmd(start) < first ? first : toYmd(start);
    state.to = last;
  }
  $('dateFrom').value = state.from;
  $('dateTo').value = state.to;

  // 機器が変わったらIFの選択もやり直す（「再読み込み」のときは選択を残す）
  if (!keepRange) pickDefaultInterfaces();

  render();
}

// 初期表示のIF: 期間内の平均が大きい順に CONFIG.defaultSeries 本
function pickDefaultInterfaces() {
  const rows = rowsInRange();
  const ranking = state.data.interfaces
    .map((name, i) => ({ i, avg: summarize(seriesOf(rows, i)).avg }))
    .filter(x => x.avg !== null)              // 全部欠測のIF（未使用ポート）は除く
    .sort((a, b) => b.avg - a.avg)
    .slice(0, CONFIG.defaultSeries);

  state.selected.clear();
  ranking.forEach((x, n) => state.selected.set(x.i, n + 1));
}

// ---------------------------------------------------------------------
// 描画（状態 → 画面）
// ---------------------------------------------------------------------
function render() {
  if (!state.data) return;
  const rows = rowsInRange();
  renderChart(rows);
  renderTable(rows);

  setStatus(`${state.device.label}: IF ${state.data.interfaces.length}本 / ` +
            `表示 ${rows.length}時点（全 ${state.data.rows.length}時点、最新 ${state.data.rows[state.data.rows.length - 1].label}）`);
}

function renderDeviceTabs() {
  const box = $('deviceTabs');
  box.innerHTML = '';
  for (const dev of CONFIG.devices) {
    const btn = document.createElement('button');
    btn.textContent = dev.label;
    btn.setAttribute('aria-pressed', String(dev === state.device));
    btn.addEventListener('click', () => selectDevice(dev));
    box.appendChild(btn);
  }
}

function renderChart(rows) {
  // 選択中のIFを色番号順に並べて、グラフ用のデータにする
  const series = [...state.selected.entries()]
    .sort((a, b) => a[1] - b[1])
    .map(([i, slot]) => ({
      name: state.data.interfaces[i],
      slot,   // 色の番号。実際の色は style.css の .series-1〜8
      values: seriesOf(rows, i),
    }));

  // X軸の文字: '2026/10/01 09:00' → '10/01 09:00'
  const labels = rows.map(r => r.label.slice(5));

  drawLineChart($('chart'), labels, series);
  $('chartNote').textContent = `${series.length} / 最大${CONFIG.maxSeries}本`;
}

function renderTable(rows) {
  const fmt = v => v === null ? '<span class="missing">—</span>' : Math.round(v).toLocaleString();
  const full = state.selected.size >= CONFIG.maxSeries;

  let html = '<tr><th></th><th>IF</th><th>最新</th><th>平均</th><th>最大</th><th>欠測</th></tr>';
  state.data.interfaces.forEach((name, i) => {
    const s = summarize(seriesOf(rows, i));
    const slot = state.selected.get(i);
    const checked = slot !== undefined;
    // 8本選択済みなら、未選択のチェックボックスは押せなくする
    const disabled = !checked && full ? 'disabled' : '';
    const swatch = checked ? `<span class="swatch series-${slot}"></span>` : '';

    html += `<tr class="${checked ? 'selected' : ''}">` +
      `<td><input type="checkbox" data-if="${i}" ${checked ? 'checked' : ''} ${disabled}></td>` +
      `<td>${swatch}${name}</td>` +
      `<td>${fmt(s.latest)}</td><td>${fmt(s.avg)}</td><td>${fmt(s.max)}</td>` +
      `<td>${s.missing ? s.missing : ''}</td></tr>`;
  });
  $('ifTable').innerHTML = html;
}

function setStatus(msg, isError = false) {
  $('status').textContent = msg;
  $('status').className = isError ? 'error' : '';
}

// ---------------------------------------------------------------------
// イベント（操作 → 状態を書き換え → render）
// ---------------------------------------------------------------------
$('dateFrom').addEventListener('change', e => { state.from = e.target.value; render(); });
$('dateTo').addEventListener('change', e => { state.to = e.target.value; render(); });
$('btnReload').addEventListener('click', () => selectDevice(state.device, { keepRange: true }));

// 表のチェックボックスは描き直すたびに作り直されるので、
// 1つずつではなく親の table でまとめて受け取る（イベント委譲）
$('ifTable').addEventListener('change', e => {
  const i = Number(e.target.dataset.if);
  if (Number.isNaN(i)) return;
  if (e.target.checked) {
    const slot = freeColorSlot();
    if (slot !== null) state.selected.set(i, slot);
  } else {
    state.selected.delete(i);
  }
  render();
});

// ---------------------------------------------------------------------
// 起動
// ---------------------------------------------------------------------
// ここまで実行できた = 対応ブラウザなので、index.html の「非対応」の表示を消す
$('unsupported').remove();

if (typeof TextDecoder === 'undefined') {
  // 旧 Edge（EdgeHTML 18 以前）など。CSVを文字に変換する機能がない
  setStatus('このブラウザは非対応です（TextDecoder がありません）。Microsoft Edge（新しい版）または Google Chrome で開いてください', true);
} else if (location.protocol === 'file:') {
  setStatus('HTMLを直接開いているためCSVを読めません。Tomcat経由（http://サーバー:ポート/...）で開いてください', true);
} else {
  selectDevice(CONFIG.devices[0]);
}
