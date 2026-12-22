// =====================================================================
// 設定ファイル
//   実際のCSVに合わせるときは、まずこのファイルだけを直す。
//   （他のファイルはこの値を読んで動くように作ってある）
//
// 書き方の約束（JavaScript の「オブジェクト」と「配列」）:
//   { 名前: 値, 名前: 値 }  … オブジェクト。名前を付けた値のまとまり。CONFIG.unit のように「.名前」で取り出す
//   [ 値, 値, 値 ]          … 配列。値を順番に並べたもの。CONFIG.servers[0] のように「[番号]」で取り出す（0 から数える）
//   '文字'                  … 文字列は ' ' で囲む。数値（60 など）は囲まない
//   各行の最後の「,」を消すとエラーになるので注意（最後の項目の後ろの「,」はあってもなくてもよい）
// =====================================================================

// export … 「このファイルの外から import で使ってよい」という印
// const CONFIG = { … } … CONFIG という名前で、設定をまとめたオブジェクトを作る
export const CONFIG = {
  // CSVの置き場所（index.html から見た相対パス、または '/csvdata/' のような絶対パス）
  //   フォルダ構成:  csvDir / <サーバ名> / <SWごとのCSV>
  //   例:            csv/server01/server01_sw01.csv
  csvDir: 'csv/',

  // サーバとSW（スイッチ）の一覧。1つのSW = 1つのCSVファイル（列がそのSWのIF）
  //   name     : csvDir の中のフォルダ名。画面のサーバのプルダウンにもこの名前がそのまま出る
  //   switches : そのサーバのフォルダにあるSWの一覧
  //     name : 画面のSWのプルダウンに出す名前
  //     file : そのSWのCSVファイル名（サーバごとに違ってよい）
  //   サーバやSWを増やすときは「フォルダ・CSVを置く」＋「ここに足す」
  //   （ブラウザからはサーバー上のフォルダの中身を一覧できないため、ここに書いておく）
  servers: [
    {
      name: 'server01',
      switches: [
        { name: 'SW01', file: 'server01_sw01.csv' },
        { name: 'SW02', file: 'server01_sw02.csv' },
        { name: 'SW03', file: 'server01_sw03.csv' },
        { name: 'SW04', file: 'server01_sw04.csv' },
      ],
    },
    {
      name: 'server02',
      switches: [
        { name: 'SW01', file: 'server02_sw01.csv' },
        { name: 'SW02', file: 'server02_sw02.csv' },
        { name: 'SW03', file: 'server02_sw03.csv' },
        { name: 'SW04', file: 'server02_sw04.csv' },
      ],
    },
    {
      name: 'server03',
      switches: [
        { name: 'SW01', file: 'server03_sw01.csv' },
        { name: 'SW02', file: 'server03_sw02.csv' },
        { name: 'SW03', file: 'server03_sw03.csv' },
        { name: 'SW04', file: 'server03_sw04.csv' },
      ],
    },
    {
      name: 'server04',
      switches: [
        { name: 'SW01', file: 'server04_sw01.csv' },
        { name: 'SW02', file: 'server04_sw02.csv' },
        { name: 'SW03', file: 'server04_sw03.csv' },
        { name: 'SW04', file: 'server04_sw04.csv' },
      ],
    },
  ],

  // 値の単位（グラフ・ツールチップ・表の見出しに出す文字だけ。値の変換はしない）
  unit: 'MB',

  // CSVの文字コード。Excel等で作られた日本語CSVなら 'shift_jis' のことが多い
  encoding: 'utf-8',

  // 「日時」が入っている列の番号（0始まり）。それ以外の列はすべてIFとして扱う
  timeColumn: 0,

  // 「値なし」とみなす文字列（大文字小文字は区別しない）
  //   CSVに 'Nothing' や空欄が入っていても、ここに書いておけば欠測として扱われる
  missingTokens: ['', 'nothing', 'null', 'n/a', '-'],

  // 測定時刻を何分単位に丸めて「同じ回の測定」とみなすか
  //   実際の時刻は 09:00:23 / 08:59:41 のように秒まであり、サーバ・SW・日ごとに少しずれる。
  //   一番近い「60分の区切り」（09:00, 21:00 など）に丸めて、別のSWの値を同じ横位置に並べる。
  //   60分なら ±30分未満のずれまで同じ回になる。30 や 10 にすると細かく分かれる（60の約数にする）
  roundMinutes: 60,

  // グラフに同時に出せるIFの数（色が見分けられる上限が8）
  maxSeries: 8,

  // 最初に表示する期間（最新から何日分）
  defaultDays: 30,
};
