// =====================================================================
// STEP2: CSVを数値に変換する（欠測の扱い）
//   解析の処理は js/csv.js にまとめてあり、完成版でも同じものを使う
// =====================================================================

import { loadCsv } from '../js/csv.js';
import { CONFIG } from '../js/config.js';

// js/csv.js は index.html（1つ上の階層）から使う前提なので、
// このページでは CSV の場所だけ1つ上を指すように変えておく
CONFIG.csvDir = '../' + CONFIG.csvDir;

async function main() {
  // 1台目のサーバの、1つ目の種類（受信量）のCSVを読む
  const server = CONFIG.servers[0];
  const type = CONFIG.dataTypes[0];
  const data = await loadCsv(server, type.id);

  // 何が返ってきたかを確認（F12 → Console に表示される）
  console.log('IF名:', data.interfaces);
  console.log('1行目:', data.rows[0]);

  // 欠測の数を数える
  let missing = 0;
  for (const row of data.rows) {
    for (const v of row.values) if (v === null) missing++;
  }
  document.getElementById('status').textContent =
    `${server.name}（${type.label}）: IF ${data.interfaces.length}本 / ${data.rows.length}時点 / 欠測 ${missing}個`;

  // 表にする（null は「欠測」と灰色で表示）
  const ifs = data.interfaces.slice(0, 8);
  let html = '<tr><th>日時</th>' + ifs.map(n => `<th>${n}</th>`).join('') + '</tr>';
  for (const row of data.rows.slice(0, 5)) {
    html += `<tr><td>${row.label}</td>` +
      row.values.slice(0, 8).map(v => v === null ? '<td class="missing">欠測</td>' : `<td>${v}</td>`).join('') +
      '</tr>';
  }
  document.getElementById('tbl').innerHTML = html;
}
main();

// ▼ やってみよう
//   1. js/config.js の missingTokens から 'nothing' を消すと、どうなるか見る
//      （toNumberOrNull が Number('Nothing') → NaN → 欠測、と判定するので結果は同じ。
//        「数値にできない文字は全部欠測」という二重の安全策になっている）
//   2. Console で最新の行を確認する
//      （main の中に window.data = data; を1行追加し、Console で data.rows[data.rows.length - 1]）
