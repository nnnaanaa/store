// =====================================================================
// STEP3: 1台分・3本のIFを折れ線グラフにする
//   データを「グラフ用の形」に整えて、js/chart-view.js の drawLineChart() に渡すだけ
//   （グラフを描く中身は js/chart-view.js を読む）
// =====================================================================

import { loadCsv } from '../js/csv.js';
import { CONFIG } from '../js/config.js';
import { seriesOf } from '../js/stats.js';
import { drawLineChart } from '../js/chart-view.js';

// STEP2 と同じく、このページは steps/ にあるので CSV の場所を1つ上にする
CONFIG.csvDir = '../' + CONFIG.csvDir;

async function main() {
  // 1台目のサーバの、1台目のSWのCSVを読む
  const server = CONFIG.servers[0];
  const data = await loadCsv(server, server.switches[0]);

  // 直近20日分（1日2点 × 20 = 40点）だけにする
  //   slice(-40) … マイナスは「後ろから数えて」。後ろから40個（= 最新の40行）を取り出す
  const rows = data.rows.slice(-40);

  // X軸の文字: '2026/10/01 09:00:23' → '10/01 09:00'（年と秒を除く。slice(5, 16) は5文字目〜15文字目）
  //   文字列にも slice が使える。文字の番号も 0 から数える（'2026/' の5文字を飛ばして、16文字目の手前まで）
  //   rows.map(r => …) … 行を1つずつ r として受け取り、その日時の文字に変えた配列を作る
  const labels = rows.map(r => r.label.slice(5, 16));

  // 先頭3本のIFを線にする。slot は色の番号（実際の色は css/style.css の .series-1〜3）
  //   [0, 1, 2].map(i => ({ … })) … 0, 1, 2 をそれぞれ「線1本ぶんの情報」に変える
  //   => の右側を ( ) で囲んでいるのは、{ } を「関数の中身」ではなく「オブジェクト」として返すため
  const series = [0, 1, 2].map(i => ({
    name: data.interfaces[i],     // 線の名前（凡例に出る）
    slot: i + 1,                  // 色の番号（1〜3）
    values: seriesOf(rows, i),    // i 番目のIFの値だけを並べた配列（欠測は null）
  }));

  // グラフを描く: 描く場所、X軸の文字、線の一覧、単位 を渡す
  drawLineChart(document.getElementById('chart'), labels, series, CONFIG.unit);
}
main();

// ▼ やってみよう
//   1. [0, 1, 2] を [0, 5, 10] に変えて、別のIFを表示する
//   2. js/chart-view.js ④ の「if (v === null) { penDown = false; return; }」を
//      「if (v === null) return;」に変えると、欠測をまたいで線がつながる。見え方を比べる
//   3. slice(-40) を slice(-14) にして、直近1週間だけにする
//   4. F12 → Elements でグラフを見ると、<path> や <circle> が並んでいるのが分かる
