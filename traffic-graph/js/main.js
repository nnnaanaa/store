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
// このファイルを読む順番のおすすめ:
//   ① state（画面の状態）→ ② 一番下の「起動」と「イベント」（何をきっかけに何が呼ばれるか）
//   → ③ selectServer / selectSwitch / reload（操作ごとの入口）→ ④ render と renderChart など（描く処理）
//
// 「状態を書き換えて render() で全部描き直す」という形にしておくと、
// どこを変えても画面がずれないので、仕組みを追いやすい。
// =====================================================================

import { CONFIG } from './config.js';
import { loadCsv } from './csv.js';
import { summarize, seriesOf } from './stats.js';
import { drawLineChart } from './chart-view.js';

// アロー関数（=>）: 「引数 => 返す値」で短く関数を書く書き方。次の行は
//   function $(id) { return document.getElementById(id); }
// と同じ意味。$('chart') と書くだけで id="chart" の部品を取り出せるようにしている（$ はただの名前）
const $ = id => document.getElementById(id);

// ---------------------------------------------------------------------
// 画面の状態（ここを見れば今何が表示されているか分かる）
// ---------------------------------------------------------------------
// const で作ったオブジェクトでも、中身（state.sw など）は書き換えられる（箱そのものを取り替えられないだけ）
const state = {
  server: null,          // 表示中のサーバ（CONFIG.servers の1つ: { name, switches }）
  sw: null,              // 表とIFの候補に使っているSW（state.server.switches の1つ: { name, file }）
  // 読み込んだCSV: SW名 → loadCsv() の結果 { interfaces, rows }
  //   一度読んだSWは覚えておき、SWを行き来しても読み直さない（再読み込みボタンで読み直す）
  //   Map … 「キー → 値」の対応表。.set(キー, 値) で入れ、.get(キー) で取り出し、.has(キー) で有るか調べる
  data: new Map(),
  from: '',              // 期間（'YYYY-MM-DD'）
  to: '',
  // 選択中のIF: { sw: SW名, name: IF名, slot: 色番号(1〜8) } の配列
  //   ・SW名とIF名の組で持つ … 別のSWの同じ名前のIF（SW01 の Gi1/0/1 と SW02 の Gi1/0/1）を区別できる
  //   ・色を「選んだ順」ではなく「IFに固定」で持つ … 他のIFを外しても残ったIFの色が変わらない
  selected: [],
};

// 表示中のSWのデータ
//   () => … は引数なしのアロー関数。currentData() と呼ぶたびに、その時点の表示中のSWのデータを返す
const currentData = () => state.data.get(state.sw.name);

// ---------------------------------------------------------------------
// 日付の小道具
// ---------------------------------------------------------------------
// Date → 'YYYY-MM-DD'（<input type="date"> の値の形式）
function toYmd(date) {
  // p(n) … 数を2桁の文字にする小道具（7 → '07'）。padStart(2, '0') は「2文字になるまで前に '0' を足す」
  const p = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

// 期間内の行だけを返す
function rowsInRange(rows) {
  // filter の => の右側を { } で囲むと、中に何行も書ける。そのときは return で「残すか（true / false）」を返す
  return rows.filter(r => {
    const d = toYmd(r.time);
    return d >= state.from && d <= state.to;   // 'YYYY-MM-DD' は文字列のまま大小比較できる
  });
}

// ---------------------------------------------------------------------
// 選択の小道具
// ---------------------------------------------------------------------
// 選択中の中から、SW名とIF名が一致するものを探す（なければ undefined）
//   .find(条件) … 条件に合う最初の1つを返す。&& は「かつ」（SW名もIF名も一致する）
const findSelected = (sw, name) => state.selected.find(s => s.sw === sw && s.name === name);
// 選択中のIFを色番号順に並べた配列（元の配列は変えない: slice() で写してから並べ替える）
//   .sort((a, b) => a.slot - b.slot) … 引き算が負なら a が前。色番号の小さい順に並ぶ
const sortedSelected = () => state.selected.slice().sort((a, b) => a.slot - b.slot);
const labelOf = s => `${s.sw} ${s.name}`;       // 画面に出す名前（例: SW01 Gi1/0/4）

// 色の割り当て: 使われていない一番小さい色番号を返す（全部使用中なら null）
function freeColorSlot() {
  // Set … 同じ値を2回入れても1つだけ残る「値の集まり」。.has(値) で入っているか調べられる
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
//   async … 中で await を使うので付ける。この関数を呼んだ側も await で終わりを待つ
async function ensureLoaded(names, force) {
  const errors = [];
  for (const name of names) {
    // force（読み直す指定）がなく、もう読んだSWなら飛ばす。continue … このSWは終わりにして次のSWへ
    if (!force && state.data.has(name)) continue;
    // SW名から、設定の { name, file }（ファイル名を知るため）を探す
    const sw = state.server.switches.find(x => x.name === name);
    // try の中でエラーが起きたら catch へ。1台のSWが読めなくても、他のSWの処理は続けられる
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
  // <select> の length に 0 を入れると、選択肢が全部消える
  // new Option(表示する文字, 値) … <option> を作る。.add(…) でプルダウンに足す
  swSel.length = 0;                               // 前のサーバのSWを消す
  for (const sw of state.server.switches) swSel.add(new Option(sw.name, sw.name));
  state.sw = state.server.switches[0];
  state.data = new Map();
  state.selected = [];
  // a = b = '' … 右から順に入る。state.to にも state.from にも '' を入れる（期間をまだ決めていない印）
  // await … showCurrentSwitch は CSV を読むので時間がかかる。終わるまで待つ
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
  // 選択中のIFがあるSWを、重ならないように names に足す
  //   配列.indexOf(値) … 値が何番目にあるか。なければ -1 なので、「< 0」は「まだ入っていない」
  for (const s of state.selected) if (names.indexOf(s.sw) < 0) names.push(s.sw);
  setStatus('読み込み中…');
  const errors = await ensureLoaded(names, true);
  //   配列.some(条件) … 1つでも条件に合えば true。表示中のSWが読めなかったら、エラーを出して終わる
  //   return 関数() … その関数を呼んでから、ここで終わる（1行で書くための書き方）
  if (errors.some(e => e.sw === state.sw.name)) return showLoadError(errors);

  // 読み直したCSVから消えたIF・読めなかったSWのIFは、選択から外す
  const before = state.selected.length;
  //   filter で「残すもの」だけの新しい配列を作り、state.selected をそれに入れ替える
  state.selected = state.selected.filter(s => {
    const d = state.data.get(s.sw);
    // d が読めていて（d && …）、その中にIF名がある（indexOf が 0 以上）なら残す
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
  //   !state.from … state.from が ''（空の文字は「偽」扱い）なら、という意味
  if (!state.from) {
    // 最新の日時をコピーした Date を作り、setDate で日にちを (defaultDays − 1) 日戻す
    //   （new Date(日時) でコピーしないと、元の行の日時まで変わってしまう）
    const start = new Date(rows[rows.length - 1].time);
    start.setDate(start.getDate() - (CONFIG.defaultDays - 1));
    // データの最初の日より前にならないようにする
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
  // まだ1つもデータが読めていなければ、何も描かない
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
  // time.getTime() … Date を「1970年からのミリ秒」の数にする（計算しやすくするため）
  // 例: 60分なら unit = 3,600,000。ミリ秒 ÷ unit を四捨五入して unit を掛けると、一番近い「ちょうど○時」になる
  const unit = CONFIG.roundMinutes * 60 * 1000;      // 分 → ミリ秒
  return Math.round(time.getTime() / unit) * unit;   // 一番近い区切りに丸める（四捨五入）
}

// 回 → X軸の文字（例: 10/01 09:00）
function formatRound(ms) {
  // ミリ秒の数から Date に戻して、月・日・時・分を取り出す（getMonth は 0 から数えるので +1）
  const d = new Date(ms);
  const p = n => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function renderChart() {
  const chosen = sortedSelected();

  // ① 横軸: 使うSW（選択がなければ表示中のSW）の、期間内の回を重複なしで集めて時刻順に
  //   選択があれば、そのSW名の一覧（同じSWが何回出てもよい。下の Set で重複は消える）
  const swNames = chosen.length > 0 ? chosen.map(s => s.sw) : [state.sw.name];
  const roundSet = new Set();                     // Set … 同じ値を2回入れても1つだけ残る
  for (const name of swNames) {
    for (const r of rowsInRange(state.data.get(name).rows)) roundSet.add(roundTime(r.time));
  }
  //   [...roundSet] … Set の中身を配列にする（「...」でばらして [ ] に並べ直す）。そのあと時刻順に並べる
  const times = [...roundSet].sort((a, b) => a - b);

  // ② 線: 選択中のIFごとに、横軸の回に合わせて値を拾う（その回の行がなければ null）
  const series = chosen.map(s => {
    const d = state.data.get(s.sw);
    // そのIFが何列目か（IF名で探す。列の並びが変わっても同じIFを指せる）
    const col = d.interfaces.indexOf(s.name);
    //   new Map([[キー, 値], [キー, 値], …]) … 組の配列から対応表を作る。ここでは「回 → その回の行」
    const rowByTime = new Map(d.rows.map(r => [roundTime(r.time), r]));   // 回 → 行
    return {
      name: labelOf(s),
      slot: s.slot,   // 色の番号。実際の色は style.css の .series-1〜8
      values: times.map(t => {
        const row = rowByTime.get(t);
        // その回の行があれば値、なければ null（線が途切れる）
        return row ? row.values[col] : null;
      }),
    };
  });

  // X軸の文字は回の時刻（秒は出さない）。実際の時刻は画面上部の「最新 …」で秒まで見られる
  //   map(formatRound) … map(t => formatRound(t)) と同じ。関数の名前をそのまま渡せる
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
  // textContent = '' … 中身を全部消す（前回の候補を消してから作り直す）
  list.textContent = '';
  for (const name of currentData().interfaces) {
    if (findSelected(state.sw.name, name)) continue;   // 選択中のものは候補に出さない
    const opt = document.createElement('option');
    // createElement('option') で <option> を作り、value に IF名を入れて datalist に足す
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
    // dataset.slot … HTML の data-slot="3" という属性になる。あとでクリックされたとき、どの札かを知るため
    btn.dataset.slot = String(s.slot);            // どの札かを、色番号（選択中で重ならない）で持たせる
    btn.title = `${labelOf(s)} を外す`;
    // title … マウスを乗せたときに出る説明。aria-label … 画面読み上げソフト向けのボタンの名前
    btn.setAttribute('aria-label', `${labelOf(s)} を外す`);
    chip.appendChild(swatch);
    chip.appendChild(label);
    chip.appendChild(btn);
    box.appendChild(chip);
  }

  // 上限に達したら入力欄と追加ボタンを使えなくする
  const full = state.selected.length >= CONFIG.maxSeries;
  // disabled = true … 入力欄やボタンを使えなくする（灰色になる）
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
  //   両方を小文字にして比べ、見つかったら CSV に書いてある正確な名前（name）を使う
  const name = currentData().interfaces.find(n => n.toLowerCase() === text.toLowerCase());
  // ここから先は「だめなら説明を出して終わる」チェックを順に並べている（return で関数を終える）
  if (!name) return setPickMsg(`${swName} に「${text}」というIFはありません。候補から選んでください`, true);
  if (findSelected(swName, name)) return setPickMsg(`${swName} ${name} はすでに表示しています`, true);

  const slot = freeColorSlot();
  if (slot === null) return setPickMsg(`表示できるのは最大${CONFIG.maxSeries}本です`, true);

  // 選択に加える（{ sw: swName, name: name, slot: slot } の省略形）。あとは render() に任せる
  state.selected.push({ sw: swName, name, slot });
  input.value = '';                                // 次のIFをすぐ打てるように空にする
  setPickMsg(`${swName} ${name} を追加しました`);
  render();
  // focus() … 入力欄にカーソルを置く（続けて次のIF名を打てる）。上限で使えなくなっていたら何もしない
  if (!input.disabled) input.focus();
}

// IFの選択欄の横のメッセージ（追加しました・エラーなど）。isError なら赤字
//   isError = false … 2つ目の引数を省略したときは false（普通のメッセージ）
function setPickMsg(msg, isError = false) {
  $('pickMsg').textContent = msg;
  $('pickMsg').className = isError ? 'pick-msg error' : 'pick-msg';
}

// 表: 表示中のSWの全IFの集計
function renderTable(rows) {
  $('tableNote').textContent = `${state.sw.name} の表示期間内の集計（単位: ${CONFIG.unit}）/ 色の印が付いたIFがグラフに出ています`;
  // fmt … 表に出す形にする小道具。null は「—」、数値は四捨五入して桁区切り（1234.6 → '1,235'）
  const fmt = v => v === null ? '<span class="missing">—</span>' : Math.round(v).toLocaleString();
  // IF名はCSVから来る文字なので、HTMLの記号に置き換えてから入れる
  //   < を &lt; にするなどしておくと、IF名に < が入っていても HTML のタグと間違えられない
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
// 部品.addEventListener('イベントの種類', 関数) … その操作が起きたときに関数を呼んでもらう
//   'change' … 選択や日付が変わったとき　'click' … クリックしたとき　'keydown' … キーを押したとき
//   e … 起きた操作の情報。e.target は操作された部品、e.target.value はその値
$('dateFrom').addEventListener('change', e => { state.from = e.target.value; render(); });
$('dateTo').addEventListener('change', e => { state.to = e.target.value; render(); });
$('serverSelect').addEventListener('change', e => selectServer(e.target.value));
$('swSelect').addEventListener('change', e => selectSwitch(e.target.value));
$('btnReload').addEventListener('click', reload);

// IFの追加: 「追加」ボタン、または入力欄で Enter
$('btnAddIf').addEventListener('click', addInterfaceFromInput);
$('ifSearch').addEventListener('keydown', e => {
  // e.key … 押されたキーの名前。Enter のときだけ追加する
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
  // e.target … 実際にクリックされた部品。closest('button') … そこから親をたどって一番近い <button> を探す
  const btn = e.target.closest('button');
  if (!btn) return;                               // 札の文字などをクリックしたときは何もしない
  // data-slot は文字（'3'）なので、Number で数（3）にしてから比べる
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
// .remove() … その部品を画面から取り除く
$('unsupported').remove();

// typeof 名前 … その名前の値の種類を文字で返す。ブラウザに TextDecoder がなければ 'undefined'
// location.protocol … 開いているページのアドレスの先頭（'http:' や 'file:'）
if (typeof TextDecoder === 'undefined') {
  // 旧 Edge（EdgeHTML 18 以前）など。CSVを文字に変換する機能がない
  setStatus('このブラウザは非対応です（TextDecoder がありません）。Microsoft Edge（新しい版）または Google Chrome で開いてください', true);
} else if (location.protocol === 'file:') {
  setStatus('HTMLを直接開いているためCSVを読めません。Tomcat経由（http://サーバー:ポート/...）で開いてください', true);
} else {
  buildServerSelect();
  selectServer(CONFIG.servers[0].name);
}
