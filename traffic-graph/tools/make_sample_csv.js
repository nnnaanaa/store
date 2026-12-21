// サンプルCSVを作るスクリプト（実データの代わり）
//   実行: node tools/make_sample_csv.js
//
// 作るCSVの形（横持ち）:
//   日時,Gi1/0/1,Gi1/0/2,...,Gi1/0/30
//   2026/10/01 09:00:23,1234,Nothing,...
//   2026/10/01 21:00:51,...
//
// - 1日2回（09:00 と 21:00 ごろ）の測定。時刻は秒まであり、ちょうど 00 秒ではない
//   測定の開始が少しずれる想定で、サーバ・SW・日ごとに 08:59:20 〜 09:01:40 くらいの幅でばらつかせる
// - サーバごとにフォルダを分け、その中にSW（スイッチ）ごとに1ファイル。1サーバにSWが4台
//     csv/server01/server01_sw01.csv 〜 server01_sw04.csv
//   ファイル名にサーバ名が入るので、サーバごとにファイル名が違う（js/config.js にサーバごとに書く）
// - 値はすべて通信量（MB）。列はそのSWのIF
// - ところどころ "Nothing" や空欄を混ぜて、欠測の扱いを試せるようにする

const fs = require('fs');
const path = require('path');

const OUT_DIR = path.join(__dirname, '..', 'csv');
const IF_COUNT = 30;
const START = new Date(2026, 9, 1);   // 2026/10/01（月は0始まり）
const END = new Date(2026, 11, 19);   // 2026/12/19
const HOURS = [9, 21];                // 測定する時（09時ごろ・21時ごろ）

const SW_COUNT = 4;                   // 1サーバあたりのSWの台数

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

  const dir = path.join(OUT_DIR, server);   // csv/server01 など
  fs.mkdirSync(dir, { recursive: true });

  for (let sw = 1; sw <= SW_COUNT; sw++) {
    // IFごとの「普段の通信量」をSWごとに決める。何本かは未使用ポート（全部 Nothing）にする
    const base = ifNames.map(() => Math.round(rand() * 900 + 50));
    const unused = new Set([IF_COUNT - dev - sw, IF_COUNT - dev - sw - 7]);
    const lines = ['日時,' + ifNames.join(',')];
    for (let d = new Date(START); d <= END; d.setDate(d.getDate() + 1)) {
      const weekend = d.getDay() === 0 || d.getDay() === 6;
      for (const hour of HOURS) {
        // 予定の時刻から -40秒 〜 +100秒 ずらす（サーバ・SW・日・回ごとに違う）
        const t = new Date(d.getFullYear(), d.getMonth(), d.getDate(), hour, 0, Math.round(rand() * 140 - 40));
        const cells = [`${t.getFullYear()}/${pad(t.getMonth() + 1)}/${pad(t.getDate())} ${pad(t.getHours())}:${pad(t.getMinutes())}:${pad(t.getSeconds())}`];
        base.forEach((b, i) => {
          const r = rand();
          if (unused.has(i)) cells.push('Nothing');          // 未使用ポート
          else if (r < 0.03) cells.push('Nothing');           // たまに取れない
          else if (r < 0.04) cells.push('');                  // 空欄パターン
          else {
            const day = hour === 9 ? 0.6 : 1.0;              // 夜のほうが多い想定
            const wk = weekend ? 0.4 : 1.0;                   // 週末は少ない
            cells.push(String(Math.round(b * day * wk * (0.8 + rand() * 0.4))));
          }
        });
        lines.push(cells.join(','));
      }
    }
    const file = `${server}_sw${pad(sw)}.csv`;
    fs.writeFileSync(path.join(dir, file), lines.join('\r\n') + '\r\n');
    console.log(`${server}/${file}: ${lines.length - 1} 行`);
  }
}
