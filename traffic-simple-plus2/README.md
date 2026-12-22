# Interface Traffic Graph (Simple Plus 2)

[シンプル＋版](../traffic-simple-plus/) に、さらに機能を4つ足した版です。
構成（HTML・CSS・JavaScript の3ファイル）は同じです。完全閉域で動きます。

## 版の関係

| 版 | フォルダ | できること |
|---|---|---|
| シンプル | `traffic-simple` | サーバ / SW・IFを選んで線を1本表示 |
| シンプル＋ | `traffic-simple-plus` | ＋ 期間切替・きりのいい目盛り・集計・マウスで値表示 |
| **シンプル＋2** | `traffic-simple-plus2` | ＋ **比較IF・平均線・欠測の印・再読み込み** |
| 完成版 | `traffic-graph` | 最大8本・日付指定・全IFの集計表・別のSWのIFも並べる・マウスで縦線と吹き出しなど |

## シンプル＋版から足した機能

| # | 機能 | 主な変更箇所 |
|---|---|---|
| ⑤ | **比較するIF**を選ぶと、2本目の線（オレンジ）を重ねる。集計の表も2行になる | `index.html` の比較の選択欄・集計の表、`app.js` の `series` |
| ⑥ | **平均線**（点線）と平均値の表示。チェックで出し入れ | `app.js` の平均線を描く所、`style.css` の `.avg-line` |
| ⑦ | **欠測の印**: 欠測した時点に、グラフの下へ短い縦線 | `app.js` の欠測の印を描く所 |
| ⑧ | **再読み込みボタン**: 選択はそのままでCSVだけ読み直す。読み込み時刻を表示 | `app.js` の `loadCsv()`、`loadedAt` |

## フォルダ構成

```
traffic-simple-plus2/
├─ index.html          画面の部品だけ
├─ style.css           見た目（線の色は --main / --sub の2つだけで管理）
├─ app.js              処理のすべて（約220行）
├─ IMPLEMENTATION.md   コードなしの実装メモ（自分で書くとき用）
└─ csv/                server01/server01_sw01.csv など（サンプル。4サーバ × SW 4台）
```

## 処理の流れ（app.js）

> 自分で書く場合は [IMPLEMENTATION.md](IMPLEMENTATION.md)（コードなし）を見ながら書くのがおすすめです。
> シンプル＋版を書けていれば、差分（⑤〜⑧）だけ足せば完成します。

1. **loadCsv()**: CSVを読み、IFと比較IFの選択肢を作る（選んでいた列番号は残す）。読み込み時刻を記録
2. **draw()**:
   1. 期間で行を絞る
   2. 描く線の一覧（`series`）を作る: 選んだIF（main）＋ 比較IF（sub、選んだときだけ）
   3. 線ごとに値を取り出して集計し、表に入れる
   4. 全部の線の最大値から目盛りを決める
   5. 線ごとに: 欠測の印 → 平均線 → 線
   6. 最後に全部の点

| 操作 | 呼ぶ関数 | CSVを読み直すか |
|---|---|---|
| SWの切り替え・再読み込み | `loadCsv()` | 読み直す |
| IF・比較IF・期間・平均線の切り替え | `draw()` | 読み直さない |

## 対応ブラウザ

シンプル版と同じです（Edge 79 以降 / Chrome 55 以降 / Firefox 52 以降 / Safari 10.1 以降。IE・旧 Edge は「非対応」と表示）。
追加した機能（`hidden` 属性、`querySelector`、SVG の点線など）は、これらのブラウザすべてで使えます。

## 動かし方

- **Tomcat**: このフォルダを `webapps\traffic-simple-plus2\` にコピーし、`http://サーバー:ポート/traffic-simple-plus2/` を開く
- **Tomcatなしで試す**: 完成版（traffic-graph）の簡易サーバーで、公開フォルダにこのフォルダを指定する

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File <traffic-graphの場所>\tools\serve.ps1 -Root <traffic-simple-plus2の場所>
```

## 実データに合わせるとき

| ファイル | 箇所 | 内容 |
|---|---|---|
| `index.html` | サーバ / SW の選択欄（`<select id="sw">`）の `<optgroup>` と `<option>` | 値は「サーバのフォルダ名/SWのCSVファイル名」。表示は「サーバ名 / SW名」。サーバやSWを増やすときは option を足す |
| `app.js` | `CSV_DIR` / `ENCODING` / `PER_DAY` / `UNIT` | CSVの場所・文字コード・1日の測定回数・単位 |
| `style.css` | `--main` / `--sub` | 線の色を変えたいとき |
