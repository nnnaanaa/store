// =====================================================================
// 画面の制御（完成版 index.html 用）
//
// 処理の流れ:
//   起動 → サーバのプルダウンを作る → 先頭のサーバの先頭のSWを読み込む → 期間を決める → render()
//   サーバ・SW・日付・IFの追加/削除 → 状態(state)を書き換える → render()
//
// 別のSWのIFも1枚のグラフに並べられる:
//   SWのプルダウンは「今どのSWのIFを一覧・追加するか」を選ぶもの。
//   選んだIFは「SW名 ＋ IF名」の組で覚えるので、SWを切り替えてもグラフに残る。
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
  server: null,          // 表示中のサーバ（CONFIG.servers の1つ: { name, switches }）
  sw: null,              // 表とIFの候補に使っているSW（state.server.switches の1つ: { name, file }）
  // 読み込んだCSV: SW名 → loadCsv() の結果 { interfaces, rows }
  //   一度読んだSWは覚えておき、SWを行き来しても読み直さない（再読み込みボタンで読み直す）
  data: new Map(),
  from: '',              // 期間（'YYYY-MM-DD'）
  to: '',
  // 選択中のIF: { sw: SW名, name: IF名, slot: 色番号(1〜8) } の配列
  //   ・SW名とIF名の組で持つ … 別のSWの同じ名前のIF（SW01 の Gi1/0/1 と SW02 の Gi1/0/1）を区別できる
  //   ・色を「選んだ順」ではなく「IFに固定」で持つ … 他のIFを外しても残ったIFの色が変わらない
  selected: [],
};

// 表示中のSWのデータ
const currentData = () => state.data.get(state.sw.name);

// ---------------------------------------------------------------------
// 日付の小道具
// ---------------------------------------------------------------------
// Date → 'YYYY-MM-DD'（<input type="date"> の値の形式）
function toYmd(date) {
  const p = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

// 期間内の行だけを返す
function rowsInRange(rows) {
  return rows.filter(r => {
    const d = toYmd(r.time);
    return d >= state.from && d <= state.to;   // 'YYYY-MM-DD' は文字列のまま大小比較できる
  });
}

// ---------------------------------------------------------------------
// 選択の小道具
// ---------------------------------------------------------------------
// 選択中の中から、SW名とIF名が一致するものを探す（なければ undefined）
const findSelected = (sw, name) => state.selected.find(s => s.sw === sw && s.name === name);
// 選択中のIFを色番号順に並べた配列（元の配列は変えない: slice() で写してから並べ替える）
const sortedSelected = () => state.selected.slice().sort((a, b) => a.slot - b.slot);
const labelOf = s => `${s.sw} ${s.name}`;       // 画面に出す名前（例: SW01 Gi1/0/4）

// 色の割り当て: 使われていない一番小さい色番号を返す（全部使用中なら null）
function freeColorSlot() {
  const used = new Set(state.selected.map(s => s.slot));
  for (let slot = 1; slot <= CONFIG.maxSeries; slot++) {
    if (!used.has(slot)) return slot;
  }
  return null;
}

// ---------------------------------------------------------------------
// CSVの読み込み
//   names に挙げたSWのうち、まだ読んでいないもの（force なら全部）を読む
//   失敗したSWは { sw, message } の一覧で返す（全部成功なら空の配列）
// ---------------------------------------------------------------------
async function ensureLoaded(names, force) {
  const errors = [];
  for (const name of names) {
    if (!force && state.data.has(name)) continue;
    const sw = state.server.switches.find(x => x.name === name);
    try {
      state.data.set(name, await loadCsv(state.server, sw));
    } catch (e) {
      state.data.delete(name);                    // 前に読んだ古いデータを残さない
      errors.push({ sw: name, message: e.message });
    }
  }
  return errors;
}

// ---------------------------------------------------------------------
// 操作ごとの入口
// ---------------------------------------------------------------------
// サーバを切り替える: SWのプルダウンをそのサーバのSWで作り直し、先頭のSWを読む。
//   読み込み済みのデータ・期間・IFの選択はやり直す（別のサーバのデータは並べない）
async function selectServer(name) {
  state.server = CONFIG.servers.find(s => s.name === name);
  const swSel = $('swSelect');
  swSel.length = 0;                               // 前のサーバのSWを消す
  for (const sw of state.server.switches) swSel.add(new Option(sw.name, sw.name));
  state.sw = state.server.switches[0];
  state.data = new Map();
  state.selected = [];
  state.from = state.to = '';
  await showCurrentSwitch();
}

// SWを切り替える: 表とIFの候補がそのSWのものになる。期間とグラフの選択はそのまま
async function selectSwitch(name) {
  state.sw = state.server.switches.find(sw => sw.name === name);
  await showCurrentSwitch();
}

// 再読み込み: 表示中のSWと、グラフに出ているIFのSWを全部読み直す。選択と期間はそのまま
async function reload() {
  const names = [state.sw.name];
  for (const s of state.selected) if (names.indexOf(s.sw) < 0) names.push(s.sw);
  setStatus('読み込み中…');
  const errors = await ensureLoaded(names, true);
  if (errors.some(e => e.sw === state.sw.name)) return showLoadError(errors);

  // 読み直したCSVから消えたIF・読めなかったSWのIFは、選択から外す
  const before = state.selected.length;
  state.selected = state.selected.filter(s => {
    const d = state.data.get(s.sw);
    return d && d.interfaces.indexOf(s.name) >= 0;
  });
  const lost = before - state.selected.length;
  setPickMsg(lost > 0 ? `読み込めなかった・見つからなかったIFが${lost}本あったため、外しました` : '', lost > 0);
  applyDateRange();
  render();
  if (errors.length > 0) setStatus(errors.map(e => e.message).join(' / '), true);
}

// 表示中のSWを（まだなら）読み込んで描く
async function showCurrentSwitch() {
  $('serverSelect').value = state.server.name;
  $('swSelect').value = state.sw.name;
  setPickMsg('');
  setStatus(`${state.server.name} / ${state.sw.name} を読み込み中…`);

  const errors = await ensureLoaded([state.sw.name], false);
  if (errors.length > 0) return showLoadError(errors);
  if (currentData().rows.length === 0) {
    setStatus(`${state.server.name} / ${state.sw.name}: データ行がありません（日時の形式や CONFIG.timeColumn を確認）`, true);
    return;
  }
  applyDateRange();
  render();
}

// 表示中のSWが読めなかったとき: 前のグラフ・表が残って紛らわしくならないよう消してから知らせる
function showLoadError(errors) {
  $('chart').innerHTML = '';
  $('ifTable').innerHTML = '';
  $('ifChips').textContent = '';
  setStatus(errors.map(e => e.message).join(' / '), true);
}

// 日付入力の範囲と値を決める（表示中のSWのデータに合わせる）
function applyDateRange() {
  const rows = currentData().rows;
  const first = toYmd(rows[0].time);
  const last = toYmd(rows[rows.length - 1].time);
  $('dateFrom').min = $('dateTo').min = first;
  $('dateFrom').max = $('dateTo').max = last;

  // 期間がまだ決まっていなければ: 最新から CONFIG.defaultDays 日分
  if (!state.from) {
    const start = new Date(rows[rows.length - 1].time);
    start.setDate(start.getDate() - (CONFIG.defaultDays - 1));
    state.from = toYmd(start) < first ? first : toYmd(start);
    state.to = last;
  }
  $('dateFrom').value = state.from;
  $('dateTo').value = state.to;
}

// ---------------------------------------------------------------------
// 描画（状態 → 画面）
// ---------------------------------------------------------------------
function render() {
  if (!currentData()) return;
  renderChart();
  renderPicker();
  const rows = rowsInRange(currentData().rows);
  renderTable(rows);

  const all = currentData().rows;
  setStatus(`${state.server.name} / ${state.sw.name}: IF ${currentData().interfaces.length}本 / ` +
            `表示 ${rows.length}時点（全 ${all.length}時点、最新 ${all[all.length - 1].label}）`);
}

// サーバのプルダウンを作る（起動時に1回だけ。SWのほうはサーバを選ぶたびに selectServer で作る）
//   new Option(表示, 値) を使うので、名前に記号が入っていても崩れない
function buildServerSelect() {
  for (const s of CONFIG.servers) $('serverSelect').add(new Option(s.name, s.name));
}

// ---------------------------------------------------------------------
// グラフ
//   実際の測定時刻は秒まであり、サーバ・SW・日ごとに少しずつずれる（09:00:23 と 08:59:41 など）。
//   そのままでは別のSWの値が同じ横位置に並ばないので、時刻を「回」に丸めてから揃える。
//   回 = 一番近い CONFIG.roundMinutes 分の区切り（60分なら 09:00:23 も 08:59:41 も 09:00 の回）
//   使うSWの期間内の回を全部集めて並べ（横軸）、各IFはその回の行があれば値、
//   なければ null（欠測と同じく線が途切れる）にする
// ---------------------------------------------------------------------

// 時刻 → 回（丸めた時刻のミリ秒）
function roundTime(time) {
  const unit = CONFIG.roundMinutes * 60 * 1000;      // 分 → ミリ秒
  return Math.round(time.getTime() / unit) * unit;   // 一番近い区切りに丸める（四捨五入）
}

// 回 → X軸の文字（例: 10/01 09:00）
function formatRound(ms) {
  const d = new Date(ms);
  const p = n => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function renderChart() {
  const chosen = sortedSelected();

  // ① 横軸: 使うSW（選択がなければ表示中のSW）の、期間内の回を重複なしで集めて時刻順に
  const swNames = chosen.length > 0 ? chosen.map(s => s.sw) : [state.sw.name];
  const roundSet = new Set();                     // Set … 同じ値を2回入れても1つだけ残る
  for (const name of swNames) {
    for (const r of rowsInRange(state.data.get(name).rows)) roundSet.add(roundTime(r.time));
  }
  const times = [...roundSet].sort((a, b) => a - b);

  // ② 線: 選択中のIFごとに、横軸の回に合わせて値を拾う（その回の行がなければ null）
  const series = chosen.map(s => {
    const d = state.data.get(s.sw);
    const col = d.interfaces.indexOf(s.name);
    const rowByTime = new Map(d.rows.map(r => [roundTime(r.time), r]));   // 回 → 行
    return {
      name: labelOf(s),
      slot: s.slot,   // 色の番号。実際の色は style.css の .series-1〜8
      values: times.map(t => {
        const row = rowByTime.get(t);
        return row ? row.values[col] : null;
      }),
    };
  });

  // X軸の文字は回の時刻（秒は出さない）。実際の時刻は画面上部の「最新 …」で秒まで見られる
  const labels = times.map(formatRound);

  drawLineChart($('chart'), labels, series, CONFIG.unit);
  $('chartNote').textContent = `${series.length} / 最大${CONFIG.maxSeries}本`;
}

// ---------------------------------------------------------------------
// IFの選択欄（検索して追加）を描く
//   ・候補（datalist）: 表示中のSWのIFのうち、まだ選ばれていないものだけ
//   ・札（chips）     : 選ばれているIF（どのSWのものも）を色の番号順に並べ、× ボタンを付ける
//   名前はCSVや設定から来る文字なので、innerHTML ではなく createElement と textContent で作る
//   （名前に < や & が入っていても崩れない）
// ---------------------------------------------------------------------
function renderPicker() {
  const list = $('ifCandidates');
  list.textContent = '';
  for (const name of currentData().interfaces) {
    if (findSelected(state.sw.name, name)) continue;   // 選択中のものは候補に出さない
    const opt = document.createElement('option');
    opt.value = name;
    list.appendChild(opt);
  }

  const box = $('ifChips');
  box.textContent = '';
  if (state.selected.length === 0) {
    const empty = document.createElement('span');
    empty.className = 'chips-empty';
    empty.textContent = 'IFが選ばれていません。上の欄にIF名を入れて「追加」してください（SWを切り替えると、別のSWのIFも追加できます）';
    box.appendChild(empty);
  }
  for (const s of sortedSelected()) {
    const chip = document.createElement('span');
    chip.className = `chip series-${s.slot}`;     // series-N で色の見本の色が決まる
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    const label = document.createElement('span');
    label.textContent = labelOf(s);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = '×';
    btn.dataset.slot = String(s.slot);            // どの札かを、色番号（選択中で重ならない）で持たせる
    btn.title = `${labelOf(s)} を外す`;
    btn.setAttribute('aria-label', `${labelOf(s)} を外す`);
    chip.appendChild(swatch);
    chip.appendChild(label);
    chip.appendChild(btn);
    box.appendChild(chip);
  }

  // 上限に達したら入力欄と追加ボタンを使えなくする
  const full = state.selected.length >= CONFIG.maxSeries;
  $('ifSearch').disabled = full;
  $('btnAddIf').disabled = full;
  $('ifSearch').placeholder = full
    ? `最大${CONFIG.maxSeries}本です（札の × で外すと追加できます）`
    : `${state.sw.name} のIF名の一部を入力（例: 1/0/2）`;
}

// 入力欄の文字のIFを（表示中のSWから）追加する。結果はメッセージ欄に出す
function addInterfaceFromInput() {
  const input = $('ifSearch');
  const text = input.value.trim();
  if (text === '') return setPickMsg('IF名を入力してください', true);

  // 候補から選ばれた正確な名前か確かめる（datalist は候補にない文字も打ててしまう）
  //   大文字小文字の違いは許す（gi1/0/1 でも Gi1/0/1 として追加）
  const swName = state.sw.name;
  const name = currentData().interfaces.find(n => n.toLowerCase() === text.toLowerCase());
  if (!name) return setPickMsg(`${swName} に「${text}」というIFはありません。候補から選んでください`, true);
  if (findSelected(swName, name)) return setPickMsg(`${swName} ${name} はすでに表示しています`, true);

  const slot = freeColorSlot();
  if (slot === null) return setPickMsg(`表示できるのは最大${CONFIG.maxSeries}本です`, true);

  state.selected.push({ sw: swName, name, slot });
  input.value = '';                                // 次のIFをすぐ打てるように空にする
  setPickMsg(`${swName} ${name} を追加しました`);
  render();
  if (!input.disabled) input.focus();
}

// IFの選択欄の横のメッセージ（追加しました・エラーなど）。isError なら赤字
function setPickMsg(msg, isError = false) {
  $('pickMsg').textContent = msg;
  $('pickMsg').className = isError ? 'pick-msg error' : 'pick-msg';
}

// 表: 表示中のSWの全IFの集計
function renderTable(rows) {
  $('tableNote').textContent = `${state.sw.name} の表示期間内の集計（単位: ${CONFIG.unit}）/ 色の印が付いたIFがグラフに出ています`;
  const fmt = v => v === null ? '<span class="missing">—</span>' : Math.round(v).toLocaleString();
  // IF名はCSVから来る文字なので、HTMLの記号に置き換えてから入れる
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  let html = '<tr><th>IF</th><th>最新</th><th>平均</th><th>最大</th><th>欠測</th></tr>';
  currentData().interfaces.forEach((name, i) => {
    const s = summarize(seriesOf(rows, i));
    const sel = findSelected(state.sw.name, name);   // グラフに出ているか
    const swatch = sel ? `<span class="swatch series-${sel.slot}"></span>` : '';

    html += `<tr class="${sel ? 'selected' : ''}">` +
      `<td>${swatch}${esc(name)}</td>` +
      `<td>${fmt(s.latest)}</td><td>${fmt(s.avg)}</td><td>${fmt(s.max)}</td>` +
      `<td>${s.missing ? s.missing : ''}</td></tr>`;
  });
  $('ifTable').innerHTML = html;
}

// 画面上部の状態表示（読み込み中・件数・エラー）。isError なら赤字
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

// 全部外す
$('btnClearIf').addEventListener('click', () => {
  state.selected = [];
  setPickMsg('全部外しました');
  render();
});

// 札の × は描き直すたびに作り直されるので、
// 1つずつではなく親（札の入れ物）でまとめて受け取る（イベント委譲）
$('ifChips').addEventListener('click', e => {
  const btn = e.target.closest('button');
  if (!btn) return;                               // 札の文字などをクリックしたときは何もしない
  const slot = Number(btn.dataset.slot);
  const target = state.selected.find(s => s.slot === slot);
  setPickMsg(`${labelOf(target)} を外しました`);
  state.selected = state.selected.filter(s => s !== target);   // 外しても、残りのIFの色は変わらない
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
