// =====================================================================
// CSVを読み込んで、プログラムで扱いやすい形に変換する
//
// 入力（横持ちCSV）:
//   日時,Gi1/0/1,Gi1/0/2,...
//   2026/10/01 09:00:23,334,Nothing,...     ← 日時は秒まであってもなくてもよい
//
// 出力:
//   {
//     interfaces: ['Gi1/0/1', 'Gi1/0/2', ...],          // ヘッダーから取ったIF名
//     rows: [
//       { time: Date, label: '2026/10/01 09:00:23', values: [334, null, ...] },
//       ...
//     ]
//   }
//   values[i] は interfaces[i] の値。欠測は null。
//   （time は日時を「Date」という日時専用の値にしたもの。label は CSV に書いてあった文字のまま）
//
// このファイルの関数（上から順に、小さい部品 → それを組み合わせた大きい処理）:
//   1. fetchCsvText()   … サーバーから CSV の文字列を取ってくる
//   2. toNumberOrNull() … セル1つの文字 → 数値 か null
//   3. parseTime()      … 日時の文字 → Date
//   4. splitCsvLine()   … 1行の文字 → セルの配列
//   5. parseWideCsv()   … CSV全体 → 上の「出力」の形（2〜4 を使う）
//   6. loadCsv()        … 1〜5 をまとめて呼ぶ。画面側（main.js）はこれだけ使う
// =====================================================================

// 設定（CSVの場所・文字コード・欠測の文字など）を config.js から借りてくる
import { CONFIG } from './config.js';

// ---------------------------------------------------------------------
// 1. サーバーからCSVファイルを取ってくる
// ---------------------------------------------------------------------
//   path: csvDir から見た場所（例: 'server01/server01_sw01.csv'）
//   export … 他のファイルから import して使えるようにする印
//   async  … 中で await（時間のかかる処理を待つ）を使う関数、という印
export async function fetchCsvText(path) {
  const url = CONFIG.csvDir + path;   // 例: 'csv/' + 'server01/server01_sw01.csv'

  // CSVは毎日更新されるので、ブラウザのキャッシュ（前に取ったコピー）を使わない（no-store）
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    // throw new Error(説明) … わざとエラーを起こして、この関数の処理をここで止める。
    //   呼び出した側の try / catch（main.js の ensureLoaded）で受け止めて、画面に説明を出す
    throw new Error(`CSVを取得できません: ${url}（HTTP ${res.status}）`);
  }

  // res.text() は UTF-8 前提なので、Shift_JIS にも対応できるよう
  // いったんバイト列（文字にする前の生のデータ）で受け取ってから、指定の文字コードで文字列にする
  const bytes = await res.arrayBuffer();
  // new TextDecoder(文字コード) … 「バイト列 → 文字列」の変換係を作る。.decode(バイト列) で変換する
  return new TextDecoder(CONFIG.encoding).decode(bytes);
}

// ---------------------------------------------------------------------
// 2. セルの文字列を「数値」か「null（欠測）」に変換する
//   例: '334' → 334、'1,234' → 1234、'Nothing' → null、'' → null、'ERR' → null
// ---------------------------------------------------------------------
export function toNumberOrNull(cell) {
  // 列が足りない行では、そのセルがなく cell が undefined（「値が決まっていない」という特別な値）になる。
  //   undefined のままだと .trim() でエラーになるので、そのときは空の文字 '' として扱う
  //   .trim() … 文字の前後の空白を取り除く
  const text = (cell === undefined ? '' : cell).trim();

  // 'Nothing' や空欄などは欠測
  //   .toLowerCase() … 小文字にする（'Nothing' も 'NOTHING' も 'nothing' として比べるため）
  //   配列.includes(値) … 配列の中にその値があれば true
  if (CONFIG.missingTokens.includes(text.toLowerCase())) return null;

  // '1,234' のような桁区切りが来ても読めるようにカンマを除く
  //   .replace(/,/g, '') … 「,」を全部（g = 全部）'' に置き換える = 消す
  //   Number(文字) … 文字を数値にする。数値にできない文字は NaN（Not a Number = 数ではない）になる
  const num = Number(text.replace(/,/g, ''));

  // 数値にできない文字（例: 'ERR'）も欠測扱いにする
  //   Number.isFinite(num) … num が普通の数（NaN や無限大でない）なら true
  return Number.isFinite(num) ? num : null;
}

// ---------------------------------------------------------------------
// 3. 日時の文字列を Date にする
//    '2026/10/01 09:00:23' / '2026/10/01 09:00' / '2026-10-01 09:00:00' のどれでも読める（秒は省略可）
// ---------------------------------------------------------------------
export function parseTime(text) {
  // .match(正規表現) … 文字が「模様」に当てはまるか調べ、当てはまれば ( ) で囲んだ部分を取り出す。
  //   当てはまらなければ null を返す
  //   模様の読み方:
  //     ^ … 先頭から　　$ … 末尾まで（途中に余計な文字があってはいけない）
  //     (\d{4}) … 数字4桁（年）　(\d{1,2}) … 数字1〜2桁（月・日・時）　(\d{2}) … 数字2桁（分・秒）
  //     [\/-] … 「/」か「-」のどちらか（日付の区切り）　[ T] … 空白か「T」（日付と時刻の区切り）
  //     (?: … )? … ( ) の中があってもなくてもよい（時刻なし・秒なしも許すため）
  const m = text.trim().match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (!m) return null;   // 日時の形でなければ null（この行は使わない）

  // 分割代入: 配列 m の中身を、左から順に名前を付けて取り出す
  //   m[0] は当てはまった全体の文字なので、先頭の「,」で読み飛ばしている
  //   h = '0' のように「= 値」を書くと、その部分がなかった（時刻・秒の省略）ときの値になる
  const [, y, mo, d, h = '0', mi = '0', s = '0'] = m;

  // new Date(年, 月, 日, 時, 分, 秒) … 日時の値を作る
  //   +y … 文字 '2026' の前に + を付けると数値 2026 になる
  //   月は 0 から数える決まり（1月 = 0）なので、1 を引く
  return new Date(+y, +mo - 1, +d, +h, +mi, +s);
}

// ---------------------------------------------------------------------
// 4. CSV 1行を列に分ける
//    ダブルクォートで囲まれた値（"a,b" など）にも対応した簡易版
//    例: 'a,"b,c",d' → ['a', 'b,c', 'd']（クォートの中のカンマは区切りではない）
// ---------------------------------------------------------------------
export function splitCsvLine(line) {
  const cells = [];        // 分けたセルを入れていく配列
  let cur = '';            // 今作っている途中のセルの文字
  let inQuotes = false;    // 今「"」の中にいるか（true / false）

  // 1文字ずつ順番に見る。i は 0, 1, 2, … と増えていく番号（line.length は文字数）
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];    // i 番目の文字
    if (inQuotes) {
      // 「"」の中にいるとき
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }   // "" は " 1文字（次の " を読み飛ばす）
      else if (ch === '"') inQuotes = false;                         // 閉じの " → クォートの外に出る
      else cur += ch;                                                // それ以外はセルの文字（, も含む）
    } else if (ch === '"') inQuotes = true;                          // 開きの " → クォートの中に入る
    else if (ch === ',') { cells.push(cur); cur = ''; }              // 区切り → セルを1つ完成させて次へ
    else cur += ch;                                                  // 普通の文字はセルに足す
    // （&& は「かつ」。配列.push(値) は配列の最後に値を足す）
  }
  cells.push(cur);         // 最後のセル（後ろにカンマがないので、ループの外で足す）
  return cells;
}

// ---------------------------------------------------------------------
// 5. CSV全体を解析する（2〜4を組み合わせる）
// ---------------------------------------------------------------------
export function parseWideCsv(text) {
  // 先頭のBOM（Excelが付けることがある見えない文字 \uFEFF）を取り除いてから行に分ける
  //   .filter(l => …) … 条件に合うものだけを残した新しい配列を作る。ここでは「空行でない行」だけ残す
  //   （!== は「等しくない」）
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim() !== '');
  if (lines.length === 0) return { interfaces: [], rows: [] };   // 空のファイルなら、空の結果を返す

  // ヘッダー行（1行目）: 日時の列以外がIF名
  const header = splitCsvLine(lines[0]).map(s => s.trim());
  // .map((name, col) => …) … map は2つ目の値として「何番目か」も受け取れる
  //   ({ name, col }) は { name: name, col: col } の省略形（名前と値の変数名が同じとき）
  //   → [{ name: '日時', col: 0 }, { name: 'Gi1/0/1', col: 1 }, …] を作り、日時の列を除く
  const ifColumns = header
    .map((name, col) => ({ name, col }))
    .filter(h => h.col !== CONFIG.timeColumn);

  const rows = [];
  // lines.slice(1) … 2行目以降（1行目はヘッダーなので除く）
  for (const line of lines.slice(1)) {
    const cells = splitCsvLine(line);
    // A || B … A が空（undefined や ''）なら B を使う。日時のセルがない行でもエラーにしないため
    const label = (cells[CONFIG.timeColumn] || '').trim();
    const time = parseTime(label);
    if (!time) continue;  // 日時が読めない行は飛ばす（壊れた行・途中の空行対策）。continue は「次の行へ」

    // 列が足りない行（書き込み途中など）でも、足りない分は null になる
    //   cells[h.col] … そのIFの列のセル。列が足りなければ undefined → toNumberOrNull が null にする
    const values = ifColumns.map(h => toNumberOrNull(cells[h.col]));
    rows.push({ time, label, values });   // { time: time, label: label, values: values } の省略形
  }

  // 追記型のCSVなので通常は時刻順だが、念のため並べ替えておく
  //   配列.sort((a, b) => a − b) … 2つを比べて、引き算が負なら a が前、正なら b が前になる
  //   Date どうしの引き算は「ミリ秒の差」になるので、古い順に並ぶ
  rows.sort((a, b) => a.time - b.time);

  return { interfaces: ifColumns.map(h => h.name), rows };
}

// ---------------------------------------------------------------------
// 6. 1台のSWのCSVを読み込む（画面側からはこれだけ呼べばよい）
//   server : CONFIG.servers の1つ（{ name, switches }）
//   sw     : そのサーバの switches の1つ（{ name, file }）
//   読むファイル: csvDir / サーバ名 / SWのファイル名
//   encodeURIComponent … 名前に空白・日本語・記号が入っていても正しいURLにする
//   （例: 'サーバ 1' → '%E3%82%B5…%201' のような、URL で使える文字に変換される）
// ---------------------------------------------------------------------
export async function loadCsv(server, sw) {
  const text = await fetchCsvText(encodeURIComponent(server.name) + '/' + encodeURIComponent(sw.file));
  return parseWideCsv(text);
}
