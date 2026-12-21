# IF通信量グラフ（シンプル＋版）

[シンプル版](../traffic-simple/) に、よく使う機能を4つだけ足した版です。
構成（HTML・CSS・JavaScript の3ファイル）と、IFを1本ずつ表示する点はシンプル版と同じです。完全閉域で動きます。

## シンプル版から足した機能

| # | 機能 | 主な変更箇所 |
|---|---|---|
| ① | **期間の切り替え**（直近7日 / 30日 / 90日 / 全期間） | `index.html` の期間の選択欄、`app.js` の `draw()` 冒頭 |
| ② | **きりのいい目盛り**（0, 200, 400… のように5段程度） | `app.js` の `niceStep()` |
| ③ | **集計の表示**（最新・平均・最大・欠測数） | `index.html` の集計欄、`app.js` の `summarize()` |
| ④ | **点にマウスを乗せると日時と値を表示** | `app.js` の点を描く所（SVG の `<title>`） |

おまけ: サーバを切り替えても、同じ列のIFを選んだままにします。

## フォルダ構成

```
traffic-simple-plus/
├─ index.html          画面の部品だけ
├─ style.css           見た目
├─ app.js              処理のすべて（約150行）
├─ IMPLEMENTATION.md   コードなしの実装メモ（自分で書くとき用）
└─ csv/                server01/traffic.csv 〜 server04/traffic.csv（サンプル。サーバごとにフォルダ）
```

## 処理の流れ（app.js）

> 自分で書く場合は [IMPLEMENTATION.md](IMPLEMENTATION.md)（コードなし）を見ながら書くのがおすすめです。
> シンプル版を書けていれば、差分（①〜④）だけ足せば完成します。

1. **loadServer()**: CSVを読み、IFの選択肢を作る（選んでいた列番号は残す）
2. **toNumber()**: セルの文字 → 数値。空欄・`Nothing` などは `null`
3. **niceStep()**: 最大値から、きりのいい目盛りの間隔を決める
4. **summarize()**: 最新・平均・最大・欠測数を計算（`null` は除く）
5. **draw()**: 期間で行を絞る → 集計を表示 → 目盛り・線・点を描く

期間・IFを切り替えたときは **draw() だけ**を呼びます（CSVは読み直さない）。

## 対応ブラウザ

シンプル版と同じです（Edge 79 以降 / Chrome 55 以降 / Firefox 52 以降 / Safari 10.1 以降。IE・旧 Edge は「非対応」と表示）。
追加した機能（SVG の `<title>` によるマウス表示など）は、これらのブラウザすべてで使えます。

## 動かし方

- **Tomcat**: このフォルダを `webapps\traffic-simple-plus\` にコピーし、`http://サーバー:ポート/traffic-simple-plus/` を開く
- **Tomcatなしで試す**: 完成版（traffic-graph）の簡易サーバーで、公開フォルダにこのフォルダを指定する

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File <traffic-graphの場所>\tools\serve.ps1 -Root <traffic-simple-plusの場所>
```

## 実データに合わせるとき

| ファイル | 箇所 | 内容 |
|---|---|---|
| `index.html` | サーバの選択欄（`<select id="server">`）の `<option>` | サーバ名（= `csv/` の中のフォルダ名）。サーバを増やすときは1行足す |
| `app.js` | `CSV_DIR` | CSVの置き場所（例: `'/csvdata/'`）。この中にサーバ名のフォルダを置く |
| `app.js` | `CSV_FILE` | 各サーバのフォルダの中のCSVファイル名（既定 `traffic.csv`） |
| `app.js` | `ENCODING` | 文字化けしたら `'shift_jis'` |
| `app.js` | `PER_DAY` | 1日の測定回数（期間 → 件数の計算に使う） |
| `app.js` | `UNIT` | 値の単位（表示のみ） |

日時は1列目にある前提です。期間は「日数 × 1日の測定回数」の件数で切り出しています（日時の解析はしていません）。
