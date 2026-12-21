// サンプルCSVを作るスクリプト（実データの代わり）
//   実行: node tools/make_sample_csv.js
//
// 作るCSVの形（横持ち）:
//   日時,Gi1/0/1,Gi1/0/2,...,Gi1/0/30
//   2026/10/01 09:00,1234,Nothing,...
//   2026/10/01 21:00,...
//
// - 1日2回（09:00 と 21:00）の測定
// - サーバごとにフォルダを分け、その中にデータの種類ごとに4ファイル
//     csv/server01/server01_rx.csv     受信量（MB）
//     csv/server01/server01_tx.csv     送信量（MB）
//     csv/server01/server01_rxerr.csv  受信エラー（件）
//     csv/server01/server01_txerr.csv  送信エラー（件）
//   ファイル名にサーバ名が入るので、サーバごとにファイル名が違う（js/config.js にサーバごとに書く）
// - 4ファイルとも、列（IF）の並びは同じ
// - ところどころ "Nothing" や空欄を混ぜて、欠測の扱いを試せるようにする

const fs = require('fs');
const path = require('path');

const OUT_DIR = path.join(__dirname, '..', 'csv');
const IF_COUNT = 30;
const START = new Date(2026, 9, 1);   // 2026/10/01（月は0始まり）
const END = new Date(2026, 11, 19);   // 2026/12/19
const TIMES = ['09:00', '21:00'];

// データの種類ごとの作り方
//   scale : 普段の値に掛ける倍率（送信は受信より少なめ）
//   error : true ならエラー件数（ほとんど 0、たまに数件〜数十件）
const TYPES = [
  { suffix: 'rx',    scale: 1.0 },
  { suffix: 'tx',    scale: 0.6 },
  { suffix: 'rxerr', error: true },
  { suffix: 'txerr', error: true },
];

// 毎回同じ結果になるよう、簡単な疑似乱数を使う
let seed = 12345;
function rand() {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
}

const pad = n => String(n).padStart(2, '0');

for (let dev = 1; dev <= 4; dev++) {
  const server = `server${pad(dev)}`;
  const ifNames = [];
  for (let i = 1; i <= IF_COUNT; i++) ifNames.push(`Gi1/0/${i}`);

  // IFごとの「普段の通信量」を決める。何本かは未使用ポート（全部 Nothing）にする
  const base = ifNames.map(() => Math.round(rand() * 900 + 50));
  const unused = new Set([IF_COUNT - dev, IF_COUNT - dev - 7]);

  const dir = path.join(OUT_DIR, server);   // csv/server01 など
  fs.mkdirSync(dir, { recursive: true });

  for (const type of TYPES) {
    const lines = ['日時,' + ifNames.join(',')];
    for (let d = new Date(START); d <= END; d.setDate(d.getDate() + 1)) {
      const weekend = d.getDay() === 0 || d.getDay() === 6;
      for (const t of TIMES) {
        const cells = [`${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${t}`];
        base.forEach((b, i) => {
          const r = rand();
          if (unused.has(i)) cells.push('Nothing');          // 未使用ポート
          else if (r < 0.03) cells.push('Nothing');           // たまに取れない
          else if (r < 0.04) cells.push('');                  // 空欄パターン
          else if (type.error) {
            // エラー件数: 9割は 0。たまに 1〜20 件、まれに 50 件前後
            const e = rand();
            cells.push(String(e < 0.9 ? 0 : e < 0.98 ? Math.ceil(rand() * 20) : 40 + Math.round(rand() * 20)));
          } else {
            const day = t === '09:00' ? 0.6 : 1.0;            // 夜のほうが多い想定
            const wk = weekend ? 0.4 : 1.0;                   // 週末は少ない
            cells.push(String(Math.round(b * type.scale * day * wk * (0.8 + rand() * 0.4))));
          }
        });
        lines.push(cells.join(','));
      }
    }
    const file = `${server}_${type.suffix}.csv`;
    fs.writeFileSync(path.join(dir, file), lines.join('\r\n') + '\r\n');
    console.log(`${server}/${file}: ${lines.length - 1} 行`);
  }
}
