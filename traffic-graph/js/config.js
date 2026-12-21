// =====================================================================
// 設定ファイル
//   実際のCSVに合わせるときは、まずこのファイルだけを直す。
//   （他のファイルはこの値を読んで動くように作ってある）
// =====================================================================

export const CONFIG = {
  // CSVの置き場所（index.html から見た相対パス、または '/csvdata/' のような絶対パス）
  //   フォルダ構成:  csvDir / <サーバ名> / <データの種類ごとのファイル>
  //   例:            csv/server01/server01_rx.csv
  csvDir: 'csv/',

  // データの種類。画面の「種類」プルダウンにこの順で出る
  //   id    : 下の servers の files で使う名前（英数字）
  //   label : 画面に出す名前
  //   unit  : 値の単位（グラフ・ツールチップの表示だけ。値の変換はしない）
  //   1枚のグラフには1つの種類だけを出す（単位の違う値を同じ縦軸に並べないため）
  dataTypes: [
    { id: 'rx',    label: '受信量',     unit: 'MB' },
    { id: 'tx',    label: '送信量',     unit: 'MB' },
    { id: 'rxerr', label: '受信エラー', unit: '件' },
    { id: 'txerr', label: '送信エラー', unit: '件' },
  ],

  // サーバの一覧
  //   name  : csvDir の中のフォルダ名。画面のサーバのプルダウンにもこの名前がそのまま出る
  //   files : データの種類（id）→ そのフォルダの中のファイル名
  //           サーバごとにファイル名が違ってよい。書いていない種類は「ファイルなし」と表示
  //   サーバを増やすときは「フォルダを作ってCSVを置く」＋「ここに1台分足す」
  //   （ブラウザからはサーバー上のフォルダの中身を一覧できないため、ここに書いておく）
  servers: [
    { name: 'server01', files: { rx: 'server01_rx.csv', tx: 'server01_tx.csv', rxerr: 'server01_rxerr.csv', txerr: 'server01_txerr.csv' } },
    { name: 'server02', files: { rx: 'server02_rx.csv', tx: 'server02_tx.csv', rxerr: 'server02_rxerr.csv', txerr: 'server02_txerr.csv' } },
    { name: 'server03', files: { rx: 'server03_rx.csv', tx: 'server03_tx.csv', rxerr: 'server03_rxerr.csv', txerr: 'server03_txerr.csv' } },
    { name: 'server04', files: { rx: 'server04_rx.csv', tx: 'server04_tx.csv', rxerr: 'server04_rxerr.csv', txerr: 'server04_txerr.csv' } },
  ],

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
