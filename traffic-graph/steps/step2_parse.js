// =====================================================================
// STEP2: CSVを数値に変換する（欠測の扱い）
//   解析の処理は js/csv.js にまとめてあり、完成版でも同じものを使う
//
// このファイルで新しく出てくる JavaScript の基本:
//   ・import       … 別のファイルにある関数や値を借りてくる
//   ・for ( of )   … 配列の中身を1つずつ取り出して、同じ処理を繰り返す
//   ・`…${ }…`     … テンプレート文字列。文字の中に ${ } で値を埋め込める
//   ・=>           … アロー関数。短く書ける関数（下の .map の所で説明）
// =====================================================================

// import { 名前 } from 'ファイル' … そのファイルが export（公開）している関数や値を使えるようにする
//   これが使えるのは、HTML 側で <script type="module"> と書いて読み込んでいるから
import { loadCsv } from '../js/csv.js';
import { CONFIG } from '../js/config.js';

// js/csv.js は index.html（1つ上の階層）から使う前提なので、
// このページでは CSV の場所だけ1つ上を指すように変えておく
//   CONFIG.csvDir … CONFIG（設定のオブジェクト）の中の csvDir という値（'csv/'）
//   '../' + 'csv/' → '../csv/' になる
CONFIG.csvDir = '../' + CONFIG.csvDir;

async function main() {
  // 1台目のサーバの、1台目のSWのCSVを読む
  //   配列[0] … 配列の先頭（番号は 0 から数える）
  const server = CONFIG.servers[0];
  const sw = server.switches[0];
  const data = await loadCsv(server, sw);   // 読み込みと解析が終わるのを待つ

  // console.log(…) … F12 → Console の画面に値を表示する。中身を確かめたいときに使う
  console.log('IF名:', data.interfaces);
  console.log('1行目:', data.rows[0]);

  // 欠測の数を数える
  //   let … const と同じく値をしまう箱だが、あとから値を入れ直せる（数を数えるときに使う）
  let missing = 0;
  // for (const row of data.rows) … data.rows の中身を先頭から1つずつ row に入れて、{ } の中を繰り返す
  for (const row of data.rows) {
    // 1行の中の値を1つずつ v に入れて調べる
    //   === は「完全に等しいか」。null は「値がない（欠測）」を表す特別な値
    //   missing++ は「missing に 1 を足す」
    for (const v of row.values) if (v === null) missing++;
  }
  // `…` で囲んだ文字列の中では、${ } の中に書いた値がそのまま文字として埋め込まれる
  document.getElementById('status').textContent =
    `${server.name} / ${sw.name}: IF ${data.interfaces.length}本 / ${data.rows.length}時点 / 欠測 ${missing}個`;

  // 表にする（null は「欠測」と灰色で表示）
  const ifs = data.interfaces.slice(0, 8);   // 横に並べすぎないよう、先頭8本だけ
  // 配列.map(n => …) … 配列の中身を1つずつ n として受け取り、=> の右側の値に変えた新しい配列を作る
  //   ここでは IF名 'Gi1/0/1' → '<th>Gi1/0/1</th>' に変えている。.join('') で1つの文字列につなぐ
  let html = '<tr><th>日時</th>' + ifs.map(n => `<th>${n}</th>`).join('') + '</tr>';
  for (const row of data.rows.slice(0, 5)) {
    // 条件 ? A : B … 「条件が正しければ A、違えば B」を1行で書く書き方（三項演算子）
    html += `<tr><td>${row.label}</td>` +
      row.values.slice(0, 8).map(v => v === null ? '<td class="missing">欠測</td>' : `<td>${v}</td>`).join('') +
      '</tr>';
    // html += … は「html の後ろに付け足す」
  }
  // innerHTML … 部品の中身を HTML として入れ替える（タグが表として解釈される）
  document.getElementById('tbl').innerHTML = html;
}
main();

// ▼ やってみよう
//   1. js/config.js の missingTokens から 'nothing' を消すと、どうなるか見る
//      （toNumberOrNull が Number('Nothing') → NaN → 欠測、と判定するので結果は同じ。
//        「数値にできない文字は全部欠測」という二重の安全策になっている）
//   2. Console で最新の行を確認する
//      （main の中に window.data = data; を1行追加し、Console で data.rows[data.rows.length - 1]）
