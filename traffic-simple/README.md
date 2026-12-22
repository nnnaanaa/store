# Interface Traffic Graph (Simple)

機能を最小限に絞り、**HTML・CSS・JavaScript の3ファイルだけ**で作った版です。
上から順に読めば全体が分かることを優先しています。完全閉域で動きます（外部ライブラリなし）。

## できること

- サーバとSWを選ぶ（4サーバ × SW 4台）。CSVは `csv/<サーバ名>/<SWのファイル名>` から読む（例: `csv/server01/server01_sw01.csv`）
- IF（30本）を1本選ぶ
- そのIFの直近60件（1日2回 × 30日）を折れ線グラフで表示
- `Nothing`・空欄・数値でない値は欠測として扱い、グラフの線を途切れさせる

## フォルダ構成

```
traffic-simple/
├─ index.html   画面の部品だけ（<style> や <script> の中身は書かない）
├─ style.css    見た目（線の色・太さもここ）
├─ app.js       処理のすべて（約100行）
├─ IMPLEMENTATION.md  コードなしの実装メモ（自分で書くとき用）
└─ csv/         server01/server01_sw01.csv など（サンプル。4サーバ × SW 4台）
```

HTML・CSS・JavaScript は完全に分けています。JavaScript が作るグラフの部品にも `style="..."` は付けず、`class` だけを付けて見た目は `style.css` で決めます。

## 完成版（traffic-graph）との違い

| 機能 | シンプル版 | 完成版 |
|---|---|---|
| ファイル数 | HTML + CSS + JS の3つ | HTML + CSS + JS 5ファイル |
| 同時に表示するIF | 1本 | 最大8本（色分け） |
| 期間 | 直近60件（固定・`SHOW` で変更） | 開始日・終了日を指定 |
| 集計表（平均・最大・欠測数） | なし（欠測数のみ表示） | あり（全IF） |
| 目盛り | 0 と最大値だけ | きりのいい数で5段階程度 |
| サーバ・SWの選び方 | 選択欄1つ（optgroup でサーバごとにまとめる） | サーバとSWのプルダウン2つ（連動） |
| 別のSWのIFを並べる | なし | あり（時刻を「回」に丸めて揃える） |
| マウスを乗せて値を見る | なし | あり（縦線と、その時点の全IFの値の吹き出し） |
| CSV中の `"..."`（クォート）対応 | なし | あり |
| 日時の解析 | しない（CSVの文字のまま、秒まで表示） | Date にして期間で絞り込み |

まずシンプル版で仕組みをつかみ、必要な機能だけ完成版を参考に足していく、という使い方を想定しています。

## 処理の流れ（app.js）

> 自分で一から書く場合は、[IMPLEMENTATION.md](IMPLEMENTATION.md)（コードなしの実装メモ）を見ながら書くのがおすすめです。

1. **loadCsv()**: 選んだSWのCSV（`csv/サーバ名/SWのファイル名`）を `fetch` で読み、1行目からIFの選択肢を作る
2. **toNumber()**: セルの文字を数値にする。空欄・`Nothing` などは `null`（欠測）
3. **draw()**: 選んだIFの列だけ取り出し、値 → 座標に変換して SVG の線を描く
   - `M` で筆を置き、`L` で線を引く。`null` で筆を上げるので、欠測の所で線が途切れる

## 対応ブラウザ

MDN のブラウザ互換性データで、使っている機能ごとに確認しています。

| ブラウザ | 対応 | 最低バージョン |
|---|---|---|
| Microsoft Edge（Chromium版） | ○ | 79 以降 |
| Google Chrome | ○ | 55 以降 |
| Firefox | ○ | 52 以降 |
| Safari | ○ | 10.1 以降 |
| 旧 Edge（EdgeHTML 18 以前） | × | 「非対応です」と表示 |
| Internet Explorer 11 | × | 「このブラウザでは表示できません」と表示 |

最低バージョンを決めているのは `async` / `await`（Chrome 55・Firefox 52・Safari 10.1）と、`TextDecoder`（Edge 79）です。
古いブラウザで動かなくなる新しい書き方（`.at()`、`??`、`?.` など）は使っていません。

## 動かし方

- **Tomcat**: このフォルダを `webapps\traffic-simple\` にコピーし、`http://サーバー:ポート/traffic-simple/` を開く
- **Tomcatなしで試す**: 完成版の簡易サーバーで、公開フォルダにこのフォルダを指定する

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File <traffic-graphの場所>\tools\serve.ps1 -Root <traffic-simpleの場所>
```

→ `http://localhost:8000/` を開く

HTMLをダブルクリック（`file://`）で開くと、CSVを読めず動きません。

## 実データに合わせるとき

| ファイル | 箇所 | 内容 |
|---|---|---|
| `index.html` | サーバ / SW の選択欄（`<select id="sw">`）の `<optgroup>` と `<option>` | 値は「サーバのフォルダ名/SWのCSVファイル名」。表示は「サーバ名 / SW名」。サーバやSWを増やすときは option を足す |
| `app.js` | `CSV_DIR` | CSVの置き場所（例: `'/csvdata/'`）。この中にサーバ名のフォルダを置き、その中にSWごとのCSVを置く |
| `app.js` | `ENCODING` | 文字化けしたら `'shift_jis'` |
| `app.js` | `SHOW` | 表示する件数 |

日時は1列目にある前提です。
