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
// =====================================================================

import { CONFIG } from './config.js';

// ---------------------------------------------------------------------
// 1. サーバーからCSVファイルを取ってくる
// ---------------------------------------------------------------------
//   path: csvDir から見た場所（例: 'server01/server01_sw01.csv'）
export async function fetchCsvText(path) {
  const url = CONFIG.csvDir + path;

  // CSVは毎日更新されるので、ブラウザのキャッシュを使わない（no-store）
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`CSVを取得できません: ${url}（HTTP ${res.status}）`);
  }

  // res.text() は UTF-8 前提なので、Shift_JIS にも対応できるよう
  // いったんバイト列で受け取ってから、指定の文字コードで文字列にする
  const bytes = await res.arrayBuffer();
  return new TextDecoder(CONFIG.encoding).decode(bytes);
}

// ---------------------------------------------------------------------
// 2. セルの文字列を「数値」か「null（欠測）」に変換する
// ---------------------------------------------------------------------
export function toNumberOrNull(cell) {
  const text = (cell === undefined ? '' : cell).trim();   // 列が足りない行では cell が undefined

  // 'Nothing' や空欄などは欠測
  if (CONFIG.missingTokens.includes(text.toLowerCase())) return null;

  // '1,234' のような桁区切りが来ても読めるようにカンマを除く
  const num = Number(text.replace(/,/g, ''));

  // 数値にできない文字（例: 'ERR'）も欠測扱いにする
  return Number.isFinite(num) ? num : null;
}

// ---------------------------------------------------------------------
// 3. 日時の文字列を Date にする
//    '2026/10/01 09:00:23' / '2026/10/01 09:00' / '2026-10-01 09:00:00' のどれでも読める（秒は省略可）
// ---------------------------------------------------------------------
export function parseTime(text) {
  const m = text.trim().match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (!m) return null;
  const [, y, mo, d, h = '0', mi = '0', s = '0'] = m;
  return new Date(+y, +mo - 1, +d, +h, +mi, +s);
}

// ---------------------------------------------------------------------
// 4. CSV 1行を列に分ける
//    ダブルクォートで囲まれた値（"a,b" など）にも対応した簡易版
// ---------------------------------------------------------------------
export function splitCsvLine(line) {
  const cells = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }   // "" は " 1文字
      else if (ch === '"') inQuotes = false;
      else cur += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') { cells.push(cur); cur = ''; }
    else cur += ch;
  }
  cells.push(cur);
  return cells;
}

// ---------------------------------------------------------------------
// 5. CSV全体を解析する（1〜4を組み合わせる）
// ---------------------------------------------------------------------
export function parseWideCsv(text) {
  // 先頭のBOM（Excelが付けることがある見えない文字）を取り除いてから行に分ける
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim() !== '');
  if (lines.length === 0) return { interfaces: [], rows: [] };

  // ヘッダー行: 日時の列以外がIF名
  const header = splitCsvLine(lines[0]).map(s => s.trim());
  const ifColumns = header
    .map((name, col) => ({ name, col }))
    .filter(h => h.col !== CONFIG.timeColumn);

  const rows = [];
  for (const line of lines.slice(1)) {
    const cells = splitCsvLine(line);
    const label = (cells[CONFIG.timeColumn] || '').trim();
    const time = parseTime(label);
    if (!time) continue;  // 日時が読めない行は飛ばす（壊れた行・途中の空行対策）

    // 列が足りない行（書き込み途中など）でも、足りない分は null になる
    const values = ifColumns.map(h => toNumberOrNull(cells[h.col]));
    rows.push({ time, label, values });
  }

  // 追記型のCSVなので通常は時刻順だが、念のため並べ替えておく
  rows.sort((a, b) => a.time - b.time);

  return { interfaces: ifColumns.map(h => h.name), rows };
}

// ---------------------------------------------------------------------
// 6. 1台のSWのCSVを読み込む（画面側からはこれだけ呼べばよい）
//   server : CONFIG.servers の1つ（{ name, switches }）
//   sw     : そのサーバの switches の1つ（{ name, file }）
//   読むファイル: csvDir / サーバ名 / SWのファイル名
//   encodeURIComponent … 名前に空白・日本語・記号が入っていても正しいURLにする
// ---------------------------------------------------------------------
export async function loadCsv(server, sw) {
  const text = await fetchCsvText(encodeURIComponent(server.name) + '/' + encodeURIComponent(sw.file));
  return parseWideCsv(text);
}
