// =====================================================================
// 折れ線グラフ（外部ライブラリなし・SVGで自前描画）
//
// 完全閉域でも動くよう、Chart.js などは使わずブラウザ標準の SVG だけで描く。
// SVG … 線・丸・文字などの図形を、HTML と同じようにタグ（<line> <circle> <text> など）で表す画像の形式。
//        JavaScript から図形を作って並べれば、それがそのまま画面に描かれる。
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
//
// 画面の座標の決まり: 左上が (0, 0)。x は右へ行くほど大きく、y は「下へ行くほど大きい」（数学のグラフと上下が逆）
// =====================================================================


// SVG要素を作るときに必要な「名前空間」の識別子。
// URLの形をしているが、ただの名前であり通信は一切発生しない。
const SVG_NS = 'http://www.w3.org/2000/svg';

// SVG要素を作って属性を設定し、親に追加する小道具
//   tag    : 作る図形の種類（'line' 'circle' 'text' など）
//   attrs  : 属性のオブジェクト（{ x1: 10, y1: 20, class: 'chart-grid' } など）
//   parent : 追加する先（省略してもよい）
//   例: svgEl('circle', { cx: 50, cy: 60, r: 3 }, svg) → <circle cx="50" cy="60" r="3"> を svg の中に追加
function svgEl(tag, attrs, parent) {
  // SVG の図形は createElement ではなく createElementNS（名前空間付き）で作らないと、画面に描かれない
  const el = document.createElementNS(SVG_NS, tag);
  // Object.entries(attrs) … オブジェクトを [名前, 値] の組の配列にする（{ x: 1 } → [['x', 1]]）
  //   const [k, v] で、組の 1つ目を k（名前）、2つ目を v（値）として取り出す
  //   setAttribute(名前, 値) … タグに属性を付ける（<circle cx="50"> の cx="50" の部分）
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (parent) parent.appendChild(el);   // appendChild … 親の中の最後に追加する
  return el;                            // 作った図形を返す（あとで文字を入れたり、動かしたりするため）
}

// ---------------------------------------------------------------------
// Y軸の目盛りを「きりのいい数」にする
//   例: 最大 1,116 → [0, 200, 400, ..., 1200]
//   count = 5 … 引数を省略したときの値（目盛りをおよそ5段にする）
// ---------------------------------------------------------------------
export function niceTicks(maxValue, count = 5) {
  if (!(maxValue > 0)) return [0, 1];                 // データなし・全部0のとき
  const rough = maxValue / count;                     // ざっくりの目盛り幅（1116 ÷ 5 = 223.2）
  // 桁（1, 10, 100, ...）: Math.log10 で「10の何乗か」（223.2 → 2.34…）を求め、Math.floor で切り捨て（2）
  //   ** はべき乗。10 ** 2 = 100
  const pow10 = 10 ** Math.floor(Math.log10(rough));
  // 桁に 1, 2, 5, 10 を掛けたもの（100, 200, 500, 1000）のうち、rough 以上で一番小さいもの（200）を使う
  //   .find(s => …) … 条件に合う最初の1つを返す
  // 通信量は整数なので、0.2 のような小数の目盛りにはしない（Math.max で最低 1）
  const step = Math.max(1, [1, 2, 5, 10].map(m => m * pow10).find(s => s >= rough));
  const ticks = [];
  // 0 から step ずつ増やし、最大値を超えた最初の目盛りまで入れる（0, 200, …, 1200）
  for (let v = 0; v < maxValue + step; v += step) ticks.push(v);
  return ticks;
}

// 前回の描画内容を覚えておき、ウィンドウの大きさが変わったら描き直す
//   （グラフの幅は描いたときの画面の幅で決まるので、幅が変わったら描き直さないと合わなくなる）
//   window.addEventListener('resize', 関数) … ウィンドウの大きさが変わるたびに、その関数を呼んでもらう
//   drawLineChart(...last) … 覚えておいた4つの引数を、ばらして渡す（drawLineChart(last[0], last[1], …) と同じ）
let last = null;
window.addEventListener('resize', () => { if (last) drawLineChart(...last); });

// ---------------------------------------------------------------------
// 本体
// ---------------------------------------------------------------------
//   unit = '' … 単位を省略したときは空の文字
export function drawLineChart(container, labels, series, unit = '') {
  last = [container, labels, series, unit];
  container.innerHTML = '';   // 前回のグラフを消す（中身を空にする）

  // ① 凡例（文字の折り返しが楽なので SVG ではなく HTML で作る）
  //   document.createElement('div') … 新しい <div> を作る（まだ画面には出ていない）
  const legend = document.createElement('div');
  legend.className = 'chart-legend';   // class="chart-legend" を付ける（見た目は CSS で決まる）
  legend.innerHTML = `<span class="chart-unit">単位: ${unit}</span>` +
    series.map(s => `<span><span class="swatch series-${s.slot}"></span>${s.name}</span>`).join('');
  container.appendChild(legend);       // ここで初めて画面に出る

  // 描画領域の大きさ（凡例の分を引く）
  //   clientWidth / clientHeight … 部品の中の幅・高さ（ピクセル）
  //   offsetHeight … 部品そのものの高さ（凡例が何行に折り返したかで変わる）
  const width = container.clientWidth;
  const height = container.clientHeight - legend.offsetHeight;
  const m = { top: 10, right: 16, bottom: 26, left: 56 };   // 軸の文字を置く余白（m = margin）
  const w = width - m.left - m.right;                       // 線を描く部分の幅
  const h = height - m.top - m.bottom;                      // 線を描く部分の高さ
  const n = labels.length;                                  // 時点の数

  // { width, height, class: … } は { width: width, height: height, class: … } の省略形
  const svg = svgEl('svg', { width, height, class: 'chart-svg' }, container);
  if (n === 0 || w <= 0 || h <= 0) return;   // データがない・狭すぎるときは枠だけで終わる（|| は「または」）

  // 値 → 座標 の変換。ここがグラフの心臓部
  //   [].concat(...配列の配列) … 線ごとの値の配列をつなげて1つの配列にする（[[1,2],[3]] → [1,2,3]）
  const allValues = [].concat(...series.map(s => s.values)).filter(v => v !== null);  // 全部の線の値を1つの配列に
  const ticks = niceTicks(Math.max(0, ...allValues));
  const yMax = ticks[ticks.length - 1];   // 一番上の目盛り（配列の最後の値）
  // x(i) … i 番目の時点の横位置。左の余白から、幅を (点の数 − 1) 等分した i 個分だけ右
  //   点が1つしかないときは、割り算できない（0 で割る）ので真ん中に置く
  const x = i => m.left + (n === 1 ? w / 2 : (i * w) / (n - 1));   // 何番目 → 横位置
  // y(v) … 値 v の縦位置。値が大きいほど上（y が小さい）にしたいので、下の端から引き算する
  const y = v => m.top + h - (v / yMax) * h;                       // 値 → 縦位置（上が大きい）

  // ② Y軸の目盛りと横の補助線
  for (const t of ticks) {
    svgEl('line', { x1: m.left, x2: m.left + w, y1: y(t), y2: y(t), class: 'chart-grid' }, svg);
    // text-anchor: 'end' … 文字の右端を x に合わせる（数字を軸の左に右寄せで並べる）
    // dominant-baseline: 'middle' … 文字の縦の真ん中を y に合わせる
    const label = svgEl('text', { x: m.left - 8, y: y(t), class: 'chart-tick', 'text-anchor': 'end', 'dominant-baseline': 'middle' }, svg);
    label.textContent = t.toLocaleString();   // toLocaleString … 1200 → '1,200' のように桁区切りを付ける
  }

  // ③ X軸の文字（全部出すと重なるので、等間隔に間引く）
  //    1つの文字に約90px必要なので、幅から個数を決める（最大8個・最低2個）。スマホなど狭い画面でも重ならない
  //    Math.min(…) は一番小さい値、Math.max(…) は一番大きい値、Math.floor は小数の切り捨て
  const xCount = Math.min(n, 8, Math.max(2, Math.floor(w / 90)));
  for (let k = 0; k < xCount; k++) {
    // k 個目の文字を、全体の何番目の時点に置くか（0 〜 n−1 を等分。Math.round で四捨五入）
    const i = xCount === 1 ? 0 : Math.round((k * (n - 1)) / (xCount - 1));
    // 左端の文字は左寄せ、右端は右寄せ、それ以外は中央寄せ（端の文字がはみ出さないように）
    const anchor = k === 0 ? 'start' : k === xCount - 1 ? 'end' : 'middle';
    const label = svgEl('text', { x: x(i), y: m.top + h + 18, class: 'chart-tick', 'text-anchor': anchor }, svg);
    label.textContent = labels[i];
  }

  // ④ 線と点
  for (const s of series) {
    // path の d 属性: 'M x y' で筆を置き、'L x y' で線を引く。
    // null（欠測）が来たら次の値で 'M' からやり直す → そこで線が途切れる
    //   例: 値 [10, 20, null, 30] → 'M…,… L…,… M…,…'（null の所で線がつながらない）
    let d = '';
    let penDown = false;   // 筆を紙に付けているか（直前に点を描いたか）
    // 配列.forEach((v, i) => { … }) … 中身を1つずつ v、その番号を i として受け取り、繰り返す
    s.values.forEach((v, i) => {
      if (v === null) { penDown = false; return; }   // 欠測: 筆を上げて、この値は飛ばす（return で次の値へ）
      // toFixed(1) … 小数点以下1桁の文字にする（123.456 → '123.5'。d の文字を短くするため）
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
  //   縦線と吹き出しは先に1つずつ作っておき、マウスが動くたびに位置と中身だけ変える
  const cursor = svgEl('line', { y1: m.top, y2: m.top + h, class: 'chart-cursor' }, svg);  // 最初は CSS で非表示
  const tooltip = document.createElement('div');
  tooltip.className = 'chart-tooltip';
  tooltip.hidden = true;   // hidden … true にすると画面に出ない
  container.appendChild(tooltip);

  // 透明な四角を一番上に重ねて、マウスの動きを受け取る
  //   （線や点の上でも、隙間の上でも、同じようにマウスの位置が分かるようにするため）
  const hit = svgEl('rect', { x: m.left, y: m.top, width: w, height: h, class: 'chart-hit' }, svg);
  // 'mousemove' … マウスが動くたびに呼ばれる。e にはマウスの位置などの情報が入っている
  hit.addEventListener('mousemove', e => {
    // e.clientX は「画面の左端から」のマウスの位置。グラフの左端（getBoundingClientRect().left）を引いて、
    // 「グラフの左端から」の位置にする
    const mx = e.clientX - svg.getBoundingClientRect().left;
    // 横位置 → 何番目の時点か: x(i) の式を逆にしたもの（(位置 − 左余白) ÷ 幅 × (点の数 − 1)）
    //   Math.round で一番近い番号にし、Math.max(0, Math.min(n − 1, …)) で 0 〜 n−1 の範囲に収める
    const i = Math.max(0, Math.min(n - 1, Math.round(((mx - m.left) / w) * (n - 1))));  // 座標 → 何番目

    // 縦線をその時点の横位置に動かし、表示する（is-visible の class を付けると CSS が表示する）
    cursor.setAttribute('x1', x(i));
    cursor.setAttribute('x2', x(i));
    cursor.classList.add('is-visible');

    // 吹き出しの中身: 日時と、線ごとの値（欠測なら「欠測」）
    tooltip.innerHTML = `<div class="chart-tooltip-title">${labels[i]}</div>` +
      series.map(s => {
        const v = s.values[i];
        const text = v === null ? '<span class="missing">欠測</span>' : `${v.toLocaleString()} ${unit}`;
        return `<div><span class="swatch series-${s.slot}"></span>${s.name}: ${text}</div>`;
      }).join('');
    tooltip.hidden = false;

    // ツールチップは縦線の右に出す。右端からはみ出すなら左に出す
    // （位置はマウスに合わせて毎回変わるので、ここだけは CSS ではなく JavaScript で指定する）
    //   tooltip.offsetWidth（吹き出しの幅）は、中身を入れて表示したあとでないと測れないので、この順番にしている
    const top = legend.offsetHeight + m.top + 4;
    let left = x(i) + 12;
    if (left + tooltip.offsetWidth > width) left = x(i) - 12 - tooltip.offsetWidth;
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
  });
  // 'mouseleave' … マウスがグラフの外に出たときに呼ばれる。縦線と吹き出しを隠す
  hit.addEventListener('mouseleave', () => {
    cursor.classList.remove('is-visible');
    tooltip.hidden = true;
  });
}
