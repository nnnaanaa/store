// =====================================================================
// 折れ線グラフ（外部ライブラリなし・SVGで自前描画）
//
// 完全閉域でも動くよう、Chart.js などは使わずブラウザ標準の SVG だけで描く。
//
// 使い方:
//   drawLineChart(container, labels, series, unit)
//     container : グラフを入れる <div>（高さは CSS で決めておく）
//     labels    : X軸の文字   ['10/01 09:00', '10/01 21:00', ...]
//     series    : 線の一覧    [{ name: 'Gi1/0/1', slot: 1, values: [334, null, ...] }, ...]
//                 slot は色の番号（1〜8）。実際の色は style.css の .series-1〜8 で決まる
//                 values[i] は labels[i] の時点の値。null は欠測 → 線を途切れさせる
//     unit      : 値の単位（'MB' など）。凡例とツールチップに出す
//
// 色や太さなどの見た目は JavaScript に書かず、すべて style.css の class で指定する。
//
// 描く順番:
//   ① 凡例（HTML） ② 目盛りと補助線 ③ X軸の文字 ④ 線と点 ⑤ マウス操作（縦線＋ツールチップ）
// =====================================================================


// SVG要素を作るときに必要な「名前空間」の識別子。
// URLの形をしているが、ただの名前であり通信は一切発生しない。
const SVG_NS = 'http://www.w3.org/2000/svg';

// SVG要素を作って属性を設定し、親に追加する小道具
function svgEl(tag, attrs, parent) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (parent) parent.appendChild(el);
  return el;
}

// ---------------------------------------------------------------------
// Y軸の目盛りを「きりのいい数」にする
//   例: 最大 1,116 → [0, 200, 400, ..., 1200]
// ---------------------------------------------------------------------
export function niceTicks(maxValue, count = 5) {
  if (!(maxValue > 0)) return [0, 1];                 // データなし・全部0のとき
  const rough = maxValue / count;                     // ざっくりの目盛り幅
  const pow10 = 10 ** Math.floor(Math.log10(rough));  // 桁（1, 10, 100, ...）
  // 桁に 1, 2, 5, 10 を掛けたもののうち、rough 以上で一番小さいものを使う
  // 通信量は整数なので、0.2 のような小数の目盛りにはしない（最低 1）
  const step = Math.max(1, [1, 2, 5, 10].map(m => m * pow10).find(s => s >= rough));
  const ticks = [];
  for (let v = 0; v < maxValue + step; v += step) ticks.push(v);
  return ticks;
}

// 前回の描画内容を覚えておき、ウィンドウの大きさが変わったら描き直す
let last = null;
window.addEventListener('resize', () => { if (last) drawLineChart(...last); });

// ---------------------------------------------------------------------
// 本体
// ---------------------------------------------------------------------
//   unit … 値の単位（'MB' など。凡例とツールチップに出す）
export function drawLineChart(container, labels, series, unit = '') {
  last = [container, labels, series, unit];
  container.innerHTML = '';   // 前回のグラフを消す

  // ① 凡例（文字の折り返しが楽なので SVG ではなく HTML で作る）
  const legend = document.createElement('div');
  legend.className = 'chart-legend';
  legend.innerHTML = `<span class="chart-unit">単位: ${unit}</span>` +
    series.map(s => `<span><span class="swatch series-${s.slot}"></span>${s.name}</span>`).join('');
  container.appendChild(legend);

  // 描画領域の大きさ（凡例の分を引く）
  const width = container.clientWidth;
  const height = container.clientHeight - legend.offsetHeight;
  const m = { top: 10, right: 16, bottom: 26, left: 56 };   // 軸の文字を置く余白
  const w = width - m.left - m.right;                       // 線を描く部分の幅
  const h = height - m.top - m.bottom;                      // 線を描く部分の高さ
  const n = labels.length;

  const svg = svgEl('svg', { width, height, class: 'chart-svg' }, container);
  if (n === 0 || w <= 0 || h <= 0) return;

  // 値 → 座標 の変換。ここがグラフの心臓部
  const allValues = [].concat(...series.map(s => s.values)).filter(v => v !== null);  // 全部の線の値を1つの配列に
  const ticks = niceTicks(Math.max(0, ...allValues));
  const yMax = ticks[ticks.length - 1];
  const x = i => m.left + (n === 1 ? w / 2 : (i * w) / (n - 1));   // 何番目 → 横位置
  const y = v => m.top + h - (v / yMax) * h;                       // 値 → 縦位置（上が大きい）

  // ② Y軸の目盛りと横の補助線
  for (const t of ticks) {
    svgEl('line', { x1: m.left, x2: m.left + w, y1: y(t), y2: y(t), class: 'chart-grid' }, svg);
    const label = svgEl('text', { x: m.left - 8, y: y(t), class: 'chart-tick', 'text-anchor': 'end', 'dominant-baseline': 'middle' }, svg);
    label.textContent = t.toLocaleString();
  }

  // ③ X軸の文字（全部出すと重なるので、等間隔に間引く）
  //    1つの文字に約90px必要なので、幅から個数を決める（最大8個・最低2個）。スマホなど狭い画面でも重ならない
  const xCount = Math.min(n, 8, Math.max(2, Math.floor(w / 90)));
  for (let k = 0; k < xCount; k++) {
    const i = xCount === 1 ? 0 : Math.round((k * (n - 1)) / (xCount - 1));
    const anchor = k === 0 ? 'start' : k === xCount - 1 ? 'end' : 'middle';
    const label = svgEl('text', { x: x(i), y: m.top + h + 18, class: 'chart-tick', 'text-anchor': anchor }, svg);
    label.textContent = labels[i];
  }

  // ④ 線と点
  for (const s of series) {
    // path の d 属性: 'M x y' で筆を置き、'L x y' で線を引く。
    // null（欠測）が来たら次の値で 'M' からやり直す → そこで線が途切れる
    let d = '';
    let penDown = false;
    s.values.forEach((v, i) => {
      if (v === null) { penDown = false; return; }
      d += `${penDown ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)} `;
      penDown = true;
    });
    svgEl('path', { d, class: `chart-line series-${s.slot}` }, svg);

    // 1日2点と点が少ないので、点も描く（前後が欠測の1点だけの値も見えるように）
    s.values.forEach((v, i) => {
      if (v !== null) svgEl('circle', { cx: x(i), cy: y(v), r: 2.5, class: `chart-point series-${s.slot}` }, svg);
    });
  }

  // ⑤ マウス操作: 一番近い時点に縦線を出し、その時点の全IFの値を表示する
  const cursor = svgEl('line', { y1: m.top, y2: m.top + h, class: 'chart-cursor' }, svg);  // 最初は CSS で非表示
  const tooltip = document.createElement('div');
  tooltip.className = 'chart-tooltip';
  tooltip.hidden = true;
  container.appendChild(tooltip);

  // 透明な四角を一番上に重ねて、マウスの動きを受け取る
  const hit = svgEl('rect', { x: m.left, y: m.top, width: w, height: h, class: 'chart-hit' }, svg);
  hit.addEventListener('mousemove', e => {
    const mx = e.clientX - svg.getBoundingClientRect().left;
    const i = Math.max(0, Math.min(n - 1, Math.round(((mx - m.left) / w) * (n - 1))));  // 座標 → 何番目

    cursor.setAttribute('x1', x(i));
    cursor.setAttribute('x2', x(i));
    cursor.classList.add('is-visible');

    tooltip.innerHTML = `<div class="chart-tooltip-title">${labels[i]}</div>` +
      series.map(s => {
        const v = s.values[i];
        const text = v === null ? '<span class="missing">欠測</span>' : `${v.toLocaleString()} ${unit}`;
        return `<div><span class="swatch series-${s.slot}"></span>${s.name}: ${text}</div>`;
      }).join('');
    tooltip.hidden = false;

    // ツールチップは縦線の右に出す。右端からはみ出すなら左に出す
    // （位置はマウスに合わせて毎回変わるので、ここだけは CSS ではなく JavaScript で指定する）
    const top = legend.offsetHeight + m.top + 4;
    let left = x(i) + 12;
    if (left + tooltip.offsetWidth > width) left = x(i) - 12 - tooltip.offsetWidth;
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
  });
  hit.addEventListener('mouseleave', () => {
    cursor.classList.remove('is-visible');
    tooltip.hidden = true;
  });
}
