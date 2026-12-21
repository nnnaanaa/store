// =====================================================================
// 画面の制御（完成版 index.html 用）
//
// 処理の流れ:
//   起動 → サーバのプルダウンを作る → 先頭のサーバを読み込む → 期間・初期IFを決める → render()
//   サーバ・日付・IFの追加/削除 → 状態(state)を書き換える → render()
//
// 「状態を書き換えて render() で全部描き直す」という形にしておくと、
// どこを変えても画面がずれないので、仕組みを追いやすい。
// =====================================================================

import { CONFIG } from './config.js';
import { loadCsv } from './csv.js';
import { summarize, seriesOf } from './stats.js';
import { drawLineChart } from './chart-view.js';

const $ = id => document.getElementById(id);

// ---------------------------------------------------------------------
// 画面の状態（ここを見れば今何が表示されているか分かる）
// ---------------------------------------------------------------------
const state = {
  server: null,          // 表示中のサーバ（CONFIG.servers の1つ: { name, files }）
  sw: null,              // 表示中のSW（state.server.switches の1つ: { name, file }）
  data: null,            // loadCsv() の結果 { interfaces, rows }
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
// 操作ごとの入口。どれも「状態を変える → loadCurrent() で読み直す」
// ---------------------------------------------------------------------
// サーバを切り替える: SWのプルダウンをそのサーバのSWで作り直し、先頭のSWを読む。期間とIFの選択はやり直す
function selectServer(name) {
  state.server = CONFIG.servers.find(s => s.name === name);
  const swSel = $('swSelect');
  swSel.length = 0;                               // 前のサーバのSWを消す
  for (const sw of state.server.switches) swSel.add(new Option(sw.name, sw.name));
  state.sw = state.server.switches[0];
  loadCurrent({ keepRange: false, keepSelection: false });
}
// SWを切り替える: 期間は残す。IFの選択はやり直す
//   （別のSWの Gi1/0/1 は、名前が同じでも別のポートなので引き継がない）
function selectSwitch(name) {
  state.sw = state.server.switches.find(sw => sw.name === name);
  loadCurrent({ keepRange: true, keepSelection: false });
}
// 再読み込み: 何も変えずに読み直す
function reload() {
  loadCurrent({ keepRange: true, keepSelection: true });
}

// ---------------------------------------------------------------------
// 今のサーバ・SWのCSVを読み込んで描く
//   keepRange     : 期間を残すか（false なら最新から CONFIG.defaultDays 日分）
//   keepSelection : 選んでいたIFを残すか。残すときは「IF名」で探し直す
//                   （CSVの列の並びが変わっていても、同じ名前のIFを選び直せる。色もそのまま）
// ---------------------------------------------------------------------
async function loadCurrent({ keepRange, keepSelection }) {
  const where = `${state.server.name} / ${state.sw.name}`;   // 表示用（例: server01 / SW01）
  $('serverSelect').value = state.server.name;
  $('swSelect').value = state.sw.name;
  setPickMsg('');
  setStatus(`${where} を読み込み中…`);

  // 読み込む前に、選んでいたIFを「名前 → 色番号」で覚えておく
  const keep = [];
  if (keepSelection && state.data) {
    for (const [i, slot] of state.selected) keep.push({ name: state.data.interfaces[i], slot });
  }

  try {
    state.data = await loadCsv(state.server, state.sw);
  } catch (e) {
    state.data = null;
    $('chart').innerHTML = '';                    // 前のグラフ・表が残って紛らわしくならないよう消す
    $('ifTable').innerHTML = '';
    $('ifChips').textContent = '';
    setStatus(e.message, true);
    return;
  }

  const rows = state.data.rows;
  if (rows.length === 0) {
    setStatus(`${where}: データ行がありません（日時の形式や CONFIG.timeColumn を確認）`, true);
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

  if (keepSelection) {
    // 覚えておいた名前のIFを、新しく読んだデータの中から探して選び直す（なければ外れる）
    state.selected.clear();
    for (const k of keep) {
      const i = state.data.interfaces.indexOf(k.name);
      if (i >= 0) state.selected.set(i, k.slot);
    }
    const lost = keep.length - state.selected.size;
    if (lost > 0) setPickMsg(`このファイルにないIFが${lost}本あったため、外しました`, true);
  } else {
    pickDefaultInterfaces();
  }

  render();
}

// 初期表示のIF: 期間内の平均が大きい順に CONFIG.defaultSeries 本（0 なら何も選ばない）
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
  renderPicker();
  renderTable(rows);

  setStatus(`${state.server.name} / ${state.sw.name}: IF ${state.data.interfaces.length}本 / ` +
            `表示 ${rows.length}時点（全 ${state.data.rows.length}時点、最新 ${state.data.rows[state.data.rows.length - 1].label}）`);
}

// サーバのプルダウンを作る（起動時に1回だけ。SWのほうはサーバを選ぶたびに selectServer で作る）
//   new Option(表示, 値) を使うので、名前に記号が入っていても崩れない
function buildServerSelect() {
  for (const s of CONFIG.servers) $('serverSelect').add(new Option(s.name, s.name));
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

  drawLineChart($('chart'), labels, series, CONFIG.unit);
  $('chartNote').textContent = `${series.length} / 最大${CONFIG.maxSeries}本`;
}

// ---------------------------------------------------------------------
// IFの選択欄（検索して追加）を描く
//   ・候補（datalist）: まだ選ばれていないIFだけを並べる
//   ・札（chips）     : 選ばれているIFを色の番号順に並べ、× ボタンを付ける
//   IF名はCSVから来る文字なので、innerHTML ではなく createElement と textContent で作る
//   （名前に < や & が入っていても崩れない）
// ---------------------------------------------------------------------
function renderPicker() {
  const list = $('ifCandidates');
  list.textContent = '';
  state.data.interfaces.forEach((name, i) => {
    if (state.selected.has(i)) return;            // 選択中のものは候補に出さない
    const opt = document.createElement('option');
    opt.value = name;
    list.appendChild(opt);
  });

  const box = $('ifChips');
  box.textContent = '';
  const chosen = [...state.selected.entries()].sort((a, b) => a[1] - b[1]);
  if (chosen.length === 0) {
    const empty = document.createElement('span');
    empty.className = 'chips-empty';
    empty.textContent = 'IFが選ばれていません。上の欄にIF名を入れて「追加」してください';
    box.appendChild(empty);
  }
  for (const [i, slot] of chosen) {
    const name = state.data.interfaces[i];
    const chip = document.createElement('span');
    chip.className = `chip series-${slot}`;     // series-N で色の見本の色が決まる
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    const label = document.createElement('span');
    label.textContent = name;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = '×';
    btn.dataset.if = String(i);                   // どのIFの札かを data-if に持たせる
    btn.title = `${name} を外す`;
    btn.setAttribute('aria-label', `${name} を外す`);
    chip.appendChild(swatch);
    chip.appendChild(label);
    chip.appendChild(btn);
    box.appendChild(chip);
  }

  // 上限に達したら入力欄と追加ボタンを使えなくする
  const full = state.selected.size >= CONFIG.maxSeries;
  $('ifSearch').disabled = full;
  $('btnAddIf').disabled = full;
  $('ifSearch').placeholder = full ? `最大${CONFIG.maxSeries}本です（札の × で外すと追加できます）` : 'IF名の一部を入力（例: 1/0/2）';
}

// 入力欄の文字のIFを追加する。結果はメッセージ欄に出す
function addInterfaceFromInput() {
  const input = $('ifSearch');
  const text = input.value.trim();
  if (text === '') return setPickMsg('IF名を入力してください', true);

  // 候補から選ばれた正確な名前か確かめる（datalist は候補にない文字も打ててしまう）
  //   大文字小文字の違いは許す（gi1/0/1 でも Gi1/0/1 として追加）
  const i = state.data.interfaces.findIndex(name => name.toLowerCase() === text.toLowerCase());
  if (i < 0) return setPickMsg(`「${text}」というIFはありません。候補から選んでください`, true);
  if (state.selected.has(i)) return setPickMsg(`${state.data.interfaces[i]} はすでに表示しています`, true);

  const slot = freeColorSlot();
  if (slot === null) return setPickMsg(`表示できるのは最大${CONFIG.maxSeries}本です`, true);

  state.selected.set(i, slot);
  input.value = '';                                // 次のIFをすぐ打てるように空にする
  setPickMsg(`${state.data.interfaces[i]} を追加しました`);
  render();
  if (!input.disabled) input.focus();
}

function setPickMsg(msg, isError = false) {
  $('pickMsg').textContent = msg;
  $('pickMsg').className = isError ? 'pick-msg error' : 'pick-msg';
}

function renderTable(rows) {
  $('tableNote').textContent = `表示期間内の集計（単位: ${CONFIG.unit}）/ 色の印が付いたIFがグラフに出ています`;
  const fmt = v => v === null ? '<span class="missing">—</span>' : Math.round(v).toLocaleString();
  // IF名はCSVから来る文字なので、HTMLの記号に置き換えてから入れる
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  let html = '<tr><th>IF</th><th>最新</th><th>平均</th><th>最大</th><th>欠測</th></tr>';
  state.data.interfaces.forEach((name, i) => {
    const s = summarize(seriesOf(rows, i));
    const slot = state.selected.get(i);
    const shown = slot !== undefined;              // グラフに出ているか
    const swatch = shown ? `<span class="swatch series-${slot}"></span>` : '';

    html += `<tr class="${shown ? 'selected' : ''}">` +
      `<td>${swatch}${esc(name)}</td>` +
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
$('serverSelect').addEventListener('change', e => selectServer(e.target.value));
$('swSelect').addEventListener('change', e => selectSwitch(e.target.value));
$('btnReload').addEventListener('click', reload);

// IFの追加: 「追加」ボタン、または入力欄で Enter
$('btnAddIf').addEventListener('click', addInterfaceFromInput);
$('ifSearch').addEventListener('keydown', e => {
  if (e.key === 'Enter') addInterfaceFromInput();
});

// 大きく表示 / 元に戻す
//   class を付け外しして CSS で広げる → グラフの枠の大きさが変わるので描き直す
//   （グラフは枠の幅・高さに合わせて描く作りなので、描き直すだけで大きくなる）
function setExpanded(on) {
  $('chartCard').classList.toggle('is-expanded', on);
  document.body.classList.toggle('has-expanded', on);   // 後ろのページのスクロールを止める
  $('btnExpand').textContent = on ? '元に戻す（Esc）' : '大きく表示';
  $('btnExpand').setAttribute('aria-pressed', String(on));
  render();
}
$('btnExpand').addEventListener('click', () => {
  setExpanded(!$('chartCard').classList.contains('is-expanded'));
});
// Esc キーでも戻す
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('chartCard').classList.contains('is-expanded')) setExpanded(false);
});

// 全部外す
$('btnClearIf').addEventListener('click', () => {
  state.selected.clear();
  setPickMsg('全部外しました');
  render();
});

// 札の × は描き直すたびに作り直されるので、
// 1つずつではなく親（札の入れ物）でまとめて受け取る（イベント委譲）
$('ifChips').addEventListener('click', e => {
  const btn = e.target.closest('button');
  if (!btn) return;                               // 札の文字などをクリックしたときは何もしない
  const i = Number(btn.dataset.if);
  setPickMsg(`${state.data.interfaces[i]} を外しました`);
  state.selected.delete(i);                       // 外しても、残りのIFの色は変わらない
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
  buildServerSelect();
  selectServer(CONFIG.servers[0].name);
}
