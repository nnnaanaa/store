// =====================================================================
// STEP3: 1台分・3本のIFを折れ線グラフにする
// =====================================================================

import { loadCsv } from '../js/csv.js';
import { CONFIG } from '../js/config.js';
import { seriesOf } from '../js/stats.js';
import { drawLineChart } from '../js/chart-view.js';

CONFIG.csvDir = '../' + CONFIG.csvDir;

async function main() {
  // 1台目のサーバの、1台目のSWのCSVを読む
  const server = CONFIG.servers[0];
  const data = await loadCsv(server, server.switches[0]);

  // 直近20日分（1日2点 × 20 = 40点）だけにする
  const rows = data.rows.slice(-40);

  // X軸の文字: '2026/10/01 09:00:23' → '10/01 09:00'（年と秒を除く。slice(5, 16) は5文字目〜15文字目）
  const labels = rows.map(r => r.label.slice(5, 16));

  // 先頭3本のIFを線にする。slot は色の番号（実際の色は css/style.css の .series-1〜3）
  const series = [0, 1, 2].map(i => ({
    name: data.interfaces[i],
    slot: i + 1,
    values: seriesOf(rows, i),
  }));

  drawLineChart(document.getElementById('chart'), labels, series, CONFIG.unit);
}
main();

// ▼ やってみよう
//   1. [0, 1, 2] を [0, 5, 10] に変えて、別のIFを表示する
//   2. js/chart-view.js ④ の「if (v === null) { penDown = false; return; }」を
//      「if (v === null) return;」に変えると、欠測をまたいで線がつながる。見え方を比べる
//   3. slice(-40) を slice(-14) にして、直近1週間だけにする
//   4. F12 → Elements でグラフを見ると、<path> や <circle> が並んでいるのが分かる
