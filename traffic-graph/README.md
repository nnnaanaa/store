# Interface Traffic Graph by Server (Learning Sample)

Tomcat 9 に置くだけで動く、CSV → グラフ表示のサンプルです。
**コードをコピペせず、理解しながら自分で組み立てる**ことを目的に、段階（STEP）ごとに分けてあります。

## 前提にしているCSV

- サーバごとにフォルダを分け、その中に**SW（スイッチ）ごとに1ファイル**（1サーバにSWが4台）
  - 例: `csv/server01/server01_sw01.csv`（サンプルは server01〜server04 の4台 × SW 4台）
  - ファイル名はサーバごとに違ってよい。サーバ名と、そのサーバのSWの名前・ファイル名は `js/config.js` の `servers` に書く（ブラウザからはサーバー上のフォルダの中身を一覧できないため）
  - 画面では「サーバ → SW → IF」の順に選ぶ。SWを切り替えながらIFを追加すれば、**別のSWのIFも1枚のグラフに並べられる**（同じサーバの中で）
- **横持ち**: 1列目が日時、2列目以降がIF（インターフェース）。IFは30本を想定
- **1行 = 1回の測定**。1日2回（サンプルでは 09:00 と 21:00 ごろ）
  - 時刻は秒まであり、ちょうど 00 秒ではない。サーバ・SW・日ごとに少しずつずれる（例: 09:00:23、08:59:41。ずれは最大でも数分）
  - 別のSWの値を並べるときは、時刻を一番近い1時間の区切り（「回」）に丸めて揃える（`roundMinutes`）
- 毎日、行が下に追記されていく
- 値がないセルは `Nothing` または空欄

```
日時,Gi1/0/1,Gi1/0/2,...,Gi1/0/30
2026/10/01 09:00:23,334,180,...,Nothing
2026/10/01 21:00:51,614,348,...,
```

サンプルCSVは `node tools/make_sample_csv.js` で作り直せます。

## 完全閉域で動く

- **外部ライブラリ・外部サイトへの参照は一切ありません。** グラフもブラウザ標準の SVG で自前描画しています（`js/chart-view.js`）。
- 必要なのは Tomcat 9 と、このフォルダ一式だけです。インターネットから何かを取得する手順はありません。
- コード中の `http://www.w3.org/2000/svg` は SVG の「名前空間」という識別子で、通信は発生しません。

## HTML・CSS・JavaScript は完全に分離

- HTML（`.html`）には `<style>` も `<script>` の中身も書かない。見た目は `css/style.css`、処理は `js/*.js`（STEPページは `steps/*.js`）
- JavaScript が画面の部品を作るときも `style="..."` は使わず、**class を付けるだけ**。色や太さは CSS で決める
  - 例: 線の色は JS が `class="series-3"` を付け、`style.css` の `.series-3` が実際の色を決める
  - 例外: ツールチップの表示位置（マウスに合わせて毎回変わるため、JS で `left` / `top` を指定）

## 対応ブラウザ

MDN のブラウザ互換性データ（browser-compat-data）で、使っている機能ごとに対応バージョンを確認しています。

| ブラウザ | 対応 | 最低バージョン |
|---|---|---|
| Microsoft Edge（Chromium版） | ○ | 79 以降 |
| Google Chrome | ○ | 61 以降 |
| Firefox | ○ | 60 以降 |
| Safari | ○ | 10.1 以降 |
| 旧 Edge（EdgeHTML 18 以前） | × | 「非対応です」と表示 |
| Internet Explorer 11 | × | 「このブラウザでは表示できません」と表示 |

最低バージョンを決めている機能:

| 機能 | 使っている所 | Chrome | Edge | Firefox | Safari |
|---|---|---|---|---|---|
| `<script type="module">`（import） | 全ページ | 61 | 79 | 60 | 10.1 |
| `async` / `await` | CSVの読み込み | 55 | 15 | 52 | 10.1 |
| `TextDecoder`（文字コード変換） | `csv.js` | 38 | 79 | 19 | 10.1 |
| `fetch` | `csv.js` | 42 | 14 | 39 | 10.1 |
| `Object.entries` | `chart-view.js` | 54 | 14 | 47 | 10.1 |
| CSS変数 `var(--…)` | `style.css` | 49 | 15 | 31 | 9.1 |

古いブラウザでは**見た目だけが少し変わる**（動作には影響しない）機能:

| 機能 | 古いブラウザでの見え方 | 対応バージョン（Chrome / Firefox / Safari） |
|---|---|---|
| 並びの隙間（flex の `gap`） | フィルター部品の間隔が詰まる | 84 / 63 / 14.1 |
| 日付入力（`type="date"`） | カレンダーが出ず、`2026-12-01` の形で手入力 | 20 / 57 / 14.1 |
| 表の見出し固定（`position: sticky`） | スクロールで見出しが流れる | 56 / 32 / 13 |
| IFの候補表示（`<datalist>`） | 候補が出ない。IF名を正確に打てば追加できる | 20 / 4 / 12.1 |

新しすぎる書き方（`.at()`、`??`、`?.`、`flatMap`、トップレベル `await` など）は、古いブラウザで動かなくなるため**使っていません**。
コードを書き足すときも、上の表より新しい機能を使う場合は MDN で対応バージョンを確認してください。

## フォルダ構成

```
traffic/
├─ index.html          完成版の画面
├─ css/style.css       見た目（色はここで一括管理）
├─ js/
│  ├─ config.js        ★設定。実データに合わせるときはまずここ
│  ├─ csv.js           CSVの取得と解析（Nothing → null）
│  ├─ stats.js         集計（平均・最大・欠測数）
│  ├─ chart-view.js    グラフ描画（SVGで自前描画・外部ライブラリなし）
│  └─ main.js          画面の制御（状態 → 描画）
├─ steps/              学習用の段階別ページ（HTML と JS を1組ずつ）
│  ├─ step1_fetch.html / step1_fetch.js
│  ├─ step2_parse.html / step2_parse.js
│  └─ step3_chart.html / step3_chart.js
├─ csv/                サンプルCSV（server01/server01_sw01.csv など。4台 × SW 4台）
└─ tools/
   ├─ make_sample_csv.js   サンプルCSVの作成
   ├─ serve.ps1            お試し用の簡易Webサーバー（PowerShell）
   └─ serve.bat            ↑をダブルクリックで起動
```

## データの流れ

```
SWごとのCSV ──fetch──▶ 文字列 ──parseWideCsv──▶ { interfaces, rows }（SWごとに覚えておく）
                                                    │
                       ┌────────────────────────────┤
                       ▼                            ▼
              表示中のSWの全IF              選択中のIF（SW名＋IF名、別のSWも可）
              stats.summarize()             時刻を「回」に丸めて横軸を揃える（main.js）
              （表: 最新・平均・最大・欠測）         │
                                                    ▼
                                         drawLineChart()（グラフ・マウスで縦線と吹き出し）
```

## 進め方（おすすめの順番）

> 自分で一から書く場合は、先に [IMPLEMENTATION.md](IMPLEMENTATION.md)（コードなしの設計メモ）を読み、それを見ながら書くのがおすすめです。

各STEPのページを Tomcat 経由で開き、**動きを見る → コードを読む → 「やってみよう」を試す**を繰り返します。
自分で作るときは、各STEPの内容を見ずに書いてみて、詰まったら見る、がおすすめです。

| STEP | ページ | 学ぶこと | 読むコード |
|---|---|---|---|
| 1 | `steps/step1_fetch.html` | ブラウザからサーバー上のCSVを読む（`fetch` / `async` / `await`） | `steps/step1_fetch.js` |
| 2 | `steps/step2_parse.html` | 文字列 → 数値への変換、**欠測（Nothing）を null にする理由** | `steps/step2_parse.js` → `js/config.js` → `js/csv.js` |
| 3 | `steps/step3_chart.html` | SVG で折れ線グラフを描く仕組み（値 → 座標の変換）、**欠測で線が途切れる**表示 | `steps/step3_chart.js` → `js/stats.js` → `js/chart-view.js` |
| 完成 | `index.html` | サーバ・SWの切替、期間指定、IFの検索・追加（最大8本、別のSWのIFも並べられる）、集計表、マウスで値の確認、再読み込み | `js/main.js` → `js/chart-view.js` |

### 理解しておきたいポイント

1. **欠測は 0 ではなく null**
   0 として扱うと「通信が0だった」ことになり、平均が下がって見えます。
   null にしておけば、集計では除外し（`stats.js`）、グラフでは線を途切れさせて（`chart-view.js` ④ で null のとき筆を上げる）「測れなかった」ことがそのまま見えます。
2. **数値にできない値はすべて欠測**
   `toNumberOrNull()` は `missingTokens` に書いた文字だけでなく、`ERR` のような想定外の文字も null にします。CSVに何が入ってきても画面が壊れないようにするためです。
3. **30本を全部1つのグラフに出さない**
   線の色を見分けられるのはせいぜい8本です。全IFは表で一覧し、見たいIFだけを「IFを追加」の欄で名前を検索して追加し、グラフに出す構成にしています。
   追加したIFは「SW01 Gi1/0/4」のように SW名付きの「札」として並び、札の × で外せます（外しても残りのIFの色は変わりません）。
   SWを切り替えても札とグラフの線は残るので、別のSWのIFを追加して並べられます。表とIFの候補は、SWのプルダウンで選んでいるSWのものです。
4. **色はIFに固定する**
   選択を外しても、残ったIFの色は変わりません（`main.js` の `state.selected` と `freeColorSlot()`）。
5. **グラフは「値 → 座標」の変換だけ**
   `chart-view.js` の `x(i)` と `y(v)` が、何番目の時点か・値の大きさを画面上の位置に変えています。あとは SVG の `<path>`（線）と `<circle>`（点）を置いているだけです。
6. **別のSWの線は「回」で揃える**
   測定時刻は秒まであり、SWごとに少しずつずれます（09:00:23 と 08:59:41 など）。そのままでは同じ横位置に並ばないので、一番近い1時間の区切りに丸めてから揃えます（`main.js` の `roundTime()`）。X軸・吹き出しの日時は丸めた時刻、画面上部の「最新」は実際の時刻（秒まで）です。
7. **マウスで縦線と吹き出し**
   グラフにマウスを乗せると、一番近い時点に縦線が出て、その時点の全部の線の値が吹き出しに出ます。マウスの位置から「何番目の時点か」を、描くときの式を逆にして求めています（`chart-view.js` ⑤）。
8. **状態 → render() で全部描き直す**
   操作のたびに `state` を書き換えて `render()` を呼ぶだけ、という形にしているので、処理の流れを追いやすくなっています。
9. **キャッシュしない**
   CSVは毎日更新されるので `fetch(url, { cache: 'no-store' })` で毎回サーバーから取ります。

## Tomcat への配置

閉域サーバーへの詳しい手順は [DEPLOY.md](DEPLOY.md) を参照。
Tomcat がないPCで試すときは [TRYOUT.md](TRYOUT.md)（PowerShell だけで動く簡易サーバー `tools\serve.bat`）を参照。

1. このフォルダを `<Tomcat>\webapps\traffic\` としてコピーする
2. ブラウザで `http://サーバー:ポート/traffic/` を開く（STEPは `/traffic/steps/step1_fetch.html`）

> HTMLをダブルクリックで開く（`file://`）と、ブラウザの制限でCSVを読めません。必ず Tomcat 経由で開いてください。
> また `type="module"` の import も `file://` では動きません。

### CSVが別の場所にある場合

`<Tomcat>\conf\Catalina\localhost\csvdata.xml` を作り、

```xml
<Context docBase="D:\csv" />
```

`js/config.js` の `csvDir` を `'/csvdata/'` にします（Tomcat の再起動が必要）。

## 実データに合わせるときのチェックリスト（js/config.js）

| 項目 | 確認すること |
|---|---|
| `servers` | サーバごとに `name`（= `csv/` の中のフォルダ名）と `switches`（SWの `name` と CSVの `file`） |
| `unit` | 値の単位（表示のみ） |
| `encoding` | 文字化けしたら `'shift_jis'` |
| `timeColumn` | 日時が何列目か（0始まり） |
| `missingTokens` | 欠測を表す文字（`Nothing` 以外にもあれば追加） |
| `roundMinutes` | 測定時刻を何分単位に丸めて「同じ回」とみなすか（既定 60。±30分未満のずれなら同じ回） |

日時の書式が `2026/10/01 09:00:23` / `2026/10/01 09:00` / `2026-10-01 09:00:00` のどれでもない場合は、`js/csv.js` の `parseTime()` を直します。

## 次のステップの例（自分で拡張してみる）

- 別のサーバのIFも1枚のグラフに並べる（今は同じサーバの中のSWどうしだけ）
- 前日比・前週比の表示
- しきい値を超えたIFを表で強調する
- グラフを画像で保存する（SVG なので `container.querySelector('svg').outerHTML` を .svg ファイルとして保存できる）
