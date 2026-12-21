// =====================================================================
// 設定ファイル
//   実際のCSVに合わせるときは、まずこのファイルだけを直す。
//   （他のファイルはこの値を読んで動くように作ってある）
// =====================================================================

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

  // グラフに同時に出せるIFの数（色が見分けられる上限が8）
  maxSeries: 8,

  // 画面を開いたとき・サーバを切り替えたときに、自動で選んでおくIFの数
  //   0 = 何も選ばない（見る人が「IFを追加」で選ぶ）
  //   1以上 = 期間内の平均が大きい順にその本数を選んでおく（全部欠測のIFは除く）
  defaultSeries: 0,

  // 最初に表示する期間（最新から何日分）
  defaultDays: 30,
};
