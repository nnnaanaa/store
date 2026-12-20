// =====================================================================
// 設定ファイル
//   実際のCSVに合わせるときは、まずこのファイルだけを直す。
//   （他のファイルはこの値を読んで動くように作ってある）
// =====================================================================

export const CONFIG = {
  // CSVの置き場所（index.html から見た相対パス、または '/csvdata/' のような絶対パス）
  csvDir: 'csv/',

  // 機器の一覧。1機器 = 1 CSVファイル
  //   id    : プログラム内で使う識別子（英数字）
  //   label : 画面に出す名前
  //   file  : csvDir の中のファイル名
  devices: [
    { id: 'device1', label: '機器1', file: 'device1.csv' },
    { id: 'device2', label: '機器2', file: 'device2.csv' },
    { id: 'device3', label: '機器3', file: 'device3.csv' },
    { id: 'device4', label: '機器4', file: 'device4.csv' },
  ],

  // CSVの文字コード。Excel等で作られた日本語CSVなら 'shift_jis' のことが多い
  encoding: 'utf-8',

  // 「日時」が入っている列の番号（0始まり）。それ以外の列はすべてIFとして扱う
  timeColumn: 0,

  // 「値なし」とみなす文字列（大文字小文字は区別しない）
  //   CSVに 'Nothing' や空欄が入っていても、ここに書いておけば欠測として扱われる
  missingTokens: ['', 'nothing', 'null', 'n/a', '-'],

  // グラフに出す単位（表示用の文字だけ。値の変換はしない）
  unit: 'MB',

  // グラフに同時に出せるIFの数（色が見分けられる上限が8）
  maxSeries: 8,

  // 最初に表示するIFの数（通信量の多い順に選ぶ）
  defaultSeries: 5,

  // 最初に表示する期間（最新から何日分）
  defaultDays: 30,
};
