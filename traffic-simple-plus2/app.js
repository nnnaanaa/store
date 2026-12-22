// =====================================================================
// Interface Traffic (Simple Plus 2) の処理
//   サーバ・SWを選ぶ → CSVを読む → IF・比較IF・期間を選ぶ → 集計とグラフを表示
//
// シンプル＋版からさらに足した機能:
//   ⑤ 比較するIFを選ぶと、2本目の線を重ねる
//   ⑥ 平均線（点線）を表示（チェックで切り替え）
//   ⑦ 欠測した時点に、グラフの下へ短い縦線の印を付ける
//   ⑧ 再読み込みボタン（選択はそのまま、CSVだけ読み直す）と読み込み時刻の表示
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
const swSelect      = document.getElementById('sw');
const ifaceSelect   = document.getElementById('iface');
const compareSelect = document.getElementById('compare');
const rangeSelect   = document.getElementById('range');
const showAvgCheck  = document.getElementById('showAvg');
const reloadButton  = document.getElementById('reload');
const msg           = document.getElementById('msg');
const chart         = document.getElementById('chart');

// ここまで実行できた = 対応ブラウザなので、「非対応」の表示を消す
// .remove() … その部品を画面から取り除く（古いブラウザでは JS がここまで動かないので、案内が残る）
document.getElementById('unsupported').remove();

// let … あとで CSV を読むたびに入れ直すので const ではなく let にする
//   rows[行][列] … 配列の中に配列が入っている形（行ごとに、セルの文字の配列）
let rows = [];             // CSVの2行目以降。rows[行][列] = セルの文字列
let loadedAt = '';         // ⑧ 最後にCSVを読み込んだ時刻（表示用）

// ===== SWを選んだら（または再読み込み）: CSVを読んで、IFの選択肢を作る =====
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
    // new Date() … 今の日時。toLocaleTimeString() … '19:00:52' のような時刻の文字にする
    loadedAt = new Date().toLocaleTimeString();

    // IFの選択肢を作り直す。今選んでいる列番号は残す
    const options = header.slice(1).map((name, i) => `<option value="${i + 1}">${name}</option>`).join('');
    // 作り直す前に、今選んでいる列番号を覚えておく（作り直すと先頭に戻ってしまうため）
    const keepMain = ifaceSelect.value;
    const keepSub = compareSelect.value;
    ifaceSelect.innerHTML = options;
    compareSelect.innerHTML = '<option value="0">なし</option>' + options;   // ⑤ 先頭は「なし」（値 0）
    // keepMain && … … 空でなく、かつ（&&）その列が新しいCSVにもあれば、選び直す（Number は文字 → 数）
    if (keepMain && Number(keepMain) < header.length) ifaceSelect.value = keepMain;
    if (keepSub && Number(keepSub) < header.length) compareSelect.value = keepSub;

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

// ===== 目盛りの間隔を「きりのいい数」にする（例: 最大 1116 → 200） =====
function niceStep(max) {
  const rough = max / 5;                                       // 5段くらいにしたい
  // Math.log10(rough) … 10 の何乗か（223 → 2.34…）。Math.floor で切り捨て（2）。Math.pow(10, 2) = 100
  const digit = Math.pow(10, Math.floor(Math.log10(rough)));   // 桁: 1, 10, 100, ...
  //   [100, 200, 500, 1000] を作り、.find で rough 以上の最初の1つを選ぶ
  const step = [1, 2, 5, 10].map(m => m * digit).find(s => s >= rough);
  return Math.max(1, step);   // 通信量は整数なので、0.2 のような小数の目盛りにはしない
}

// ===== 集計（null は除いて計算する。0 として数えると平均が下がってしまう） =====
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

// 集計の表の1行に値を入れる（row = <tr>、行の中の class で場所を探す）
function fillRow(row, name, s) {
  // row.querySelector('.name') … row（表の1行）の中から class="name" の部品を探す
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
  //   rows.slice(-件数) … 後ろから（最新から）その件数を取り出す。days が 0（全期間）なら全部
  const recent = days > 0 ? rows.slice(-days * PER_DAY) : rows;
  // 各行の 0列目（日時の文字）の配列
  const labels = recent.map(r => r[0]);
  const last = labels.length > 0 ? labels[labels.length - 1] : '';

  // 描く線の一覧。kind は CSS の class（main = 青、sub = オレンジ）
  //   [{ … }] … オブジェクト（{ 名前: 値 }）が1つ入った配列。比較IFがあれば push で2つ目を足す
  const series = [{ col: Number(ifaceSelect.value), kind: 'main' }];
  if (Number(compareSelect.value) > 0) {                 // ⑤ 比較IFが「なし」以外なら2本目を足す
    series.push({ col: Number(compareSelect.value), kind: 'sub' });
  }
  series.forEach(s => {
    // オブジェクトにはあとから s.name = … のように値を足せる
    //   options[番号].text … 選択肢の表示文字（列番号は 1 から、options は 0 から数えるので −1）
    s.name = ifaceSelect.options[s.col - 1].text;        // IF名（選択肢の表示文字）
    s.values = recent.map(r => toNumber(r[s.col]));
    s.stats = summarize(s.values);
  });

  // 集計の表: 1行目は選んだIF、2行目は比較IF（なければ隠す）
  fillRow(document.getElementById('rowMain'), series[0].name, series[0].stats);
  const rowSub = document.getElementById('rowSub');
  // hidden = true … その部品を隠す。線が1本（比較なし）なら2行目を隠す
  rowSub.hidden = series.length < 2;
  if (series.length > 1) fillRow(rowSub, series[1].name, series[1].stats);

  // 値 → 座標 の変換。縦の大きさは、全部の線の最大値に合わせる
  const W = 900, H = 380, LEFT = 70, RIGHT = 20, BOTTOM = 50, TOP = 25;
  //   線ごとの最大値（null なら 0）を並べて、その中の一番大きい値。最低でも 1
  const maxAll = Math.max(1, ...series.map(s => s.stats.max === null ? 0 : s.stats.max));
  const step = niceStep(maxAll);
  //   Math.ceil … 切り上げ。最大値を目盛りの間隔で割って切り上げ、間隔を掛けると「一番上の目盛り」になる
  const top = Math.ceil(maxAll / step) * step;           // 一番上の目盛り
  const n = labels.length;
  // x(i) … i 番目の点の横位置。y(v) … 値 v の縦位置（SVG は下ほど y が大きいので、下端から引き算）
  const x = i => LEFT + i * (W - LEFT - RIGHT) / Math.max(1, n - 1);
  const y = v => H - BOTTOM - v / top * (H - BOTTOM - TOP);
  const baseY = y(0);                                    // 0 の線の高さ

  // svg … グラフの中身の文字。図形を1つ作るたびに += で後ろに付け足していき、最後にまとめて入れる
  let svg = '';

  // 目盛り（横線と数字）
  //   t を 0 から step ずつ増やし（t += step）、一番上の目盛りまで繰り返す
  for (let t = 0; t <= top; t += step) {
    svg += `<line class="${t === 0 ? 'axis' : 'grid'}" x1="${LEFT}" y1="${y(t)}" x2="${W - RIGHT}" y2="${y(t)}"/>`;
    svg += `<text x="${LEFT - 6}" y="${y(t) + 4}" text-anchor="end">${t.toLocaleString()}</text>`;
  }

  // X軸: 先頭・真ん中・最後の日時だけ出す
  if (n > 0) {
    // 真ん中の番号（Math.floor … 小数の切り捨て）
    const mid = Math.floor((n - 1) / 2);
    svg += `<text x="${x(0)}" y="${H - 8}">${labels[0]}</text>`;
    if (n > 2) svg += `<text x="${x(mid)}" y="${H - 8}" text-anchor="middle">${labels[mid]}</text>`;
    svg += `<text x="${x(n - 1)}" y="${H - 8}" text-anchor="end">${last}</text>`;
  }

  // k … 何本目の線か（0 = 選んだIF、1 = 比較IF）。欠測の印をずらすのに使う
  series.forEach((s, k) => {
    // ⑦ 欠測の印: 0 の線の下に短い縦線。線ごとに少し下にずらして重ならないようにする
    const markTop = baseY + 6 + k * 10;
    s.values.forEach((v, i) => {
      if (v === null) {
        svg += `<line class="missing-mark ${s.kind}" x1="${x(i)}" y1="${markTop}" x2="${x(i)}" y2="${markTop + 6}"/>`;
      }
    });

    // ⑥ 平均線（点線）と「平均」の文字
    // .checked … チェックボックスにチェックが付いていれば true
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

  // 期間内に値が1つもない線の名前の一覧。join('・') で「・」でつないで表示する
  const empty = series.filter(s => s.stats.max === null).map(s => s.name);
  msg.textContent = `${n}件を表示 / 最新: ${last || 'なし'} / 読み込み: ${loadedAt}` +
    (empty.length > 0 ? `（${empty.join('・')} は期間内にデータがありません）` : '');
}

// ===== 起動 =====
// 部品.addEventListener('change', 関数) … 選択が変わったときに、その関数を呼んでもらう
//   （'click' はクリックしたとき）。関数名だけを渡す（loadCsv() と書くと、その場で呼んでしまう）
swSelect.addEventListener('change', loadCsv);
reloadButton.addEventListener('click', loadCsv);   // ⑧ 選択はそのまま、CSVだけ読み直す
ifaceSelect.addEventListener('change', draw);         // 以下はCSVを読み直さず、描き直すだけ
compareSelect.addEventListener('change', draw);
rangeSelect.addEventListener('change', draw);
showAvgCheck.addEventListener('change', draw);
loadCsv();
