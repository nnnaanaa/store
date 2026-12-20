// =====================================================================
// グラフ描画（Chart.js をラップする）
//   Chart.js は index.html の <script> で読み込まれ、window.Chart として使える
// =====================================================================

import { CONFIG } from './config.js';

// CSS変数（style.css で定義した色など）を JavaScript から読む
export function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

let chart = null;   // 前回描いたグラフ。描き直す前に破棄する

// labels : X軸の文字（['10/01 09:00', ...]）
// series : [{ name: 'Gi1/0/1', color: '#257de0', values: [334, null, ...] }, ...]
export function drawLineChart(canvas, labels, series) {
  // 同じ canvas に new Chart を重ねるとエラーになるので、先に破棄する
  if (chart) chart.destroy();

  chart = new Chart(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: series.map(s => ({
        label: s.name,
        data: s.values,          // null の点は描かれない → 線が途切れる
        borderColor: s.color,
        backgroundColor: s.color,
        borderWidth: 2,
        pointRadius: 2,          // 1日2点しかないので点も見せる
        pointHoverRadius: 5,
        spanGaps: false,         // 欠測をまたいで線をつながない（欠測が見えるように）
      })),
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      // マウスを乗せた時刻の全IFの値をまとめて表示する
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'top',
          align: 'end',
          labels: { color: cssVar('--text-primary'), boxWidth: 14, boxHeight: 3 },
        },
        tooltip: {
          callbacks: {
            // 欠測の点は「欠測」と表示する
            label: ctx => ` ${ctx.dataset.label}: ${ctx.raw === null ? '欠測' : ctx.raw.toLocaleString() + ' ' + CONFIG.unit}`,
          },
        },
      },
      scales: {
        x: {
          ticks: { color: cssVar('--text-secondary'), maxTicksLimit: 10, maxRotation: 0 },
          grid: { display: false },
        },
        y: {
          beginAtZero: true,
          title: { display: true, text: CONFIG.unit, color: cssVar('--text-secondary') },
          ticks: { color: cssVar('--text-secondary') },
          grid: { color: cssVar('--grid') },
        },
      },
    },
  });
}
