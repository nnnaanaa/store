# 閉域サーバーへの配置手順

対象: Tomcat 9 が動いている Windows Server（インターネット接続なし）
配置するもの: このフォルダ（`traffic-graph`）一式。外部ライブラリや追加のインストールは不要です。

---

## 0. 前提の確認

| 項目 | 条件 |
|---|---|
| Tomcat | 9.x がサービスとして起動している |
| 閲覧するブラウザ | Edge（Chromium版）79 以降 / Chrome 61 以降 / Firefox 60 以降 / Safari 10.1 以降。**Internet Explorer・旧 Edge（EdgeHTML）では動きません**（画面に「非対応」と表示されます）。詳細は README の「対応ブラウザ」 |
| 作業権限 | サーバーの管理者権限（`Program Files` 配下へのコピー、ファイアウォール設定のため） |

---

## 1. 持ち込むファイルを用意する（ネットにつながるPCで）

1. GitHub の `store` リポジトリから `traffic-graph` フォルダを取得する（ZIP ダウンロードなど）
2. 閉域に持ち込むのは次のファイルだけで足ります

```
traffic-graph/
├─ index.html
├─ css/style.css
├─ js/（config.js, csv.js, stats.js, chart-view.js, main.js）
├─ steps/          ← 学習用。本番で不要なら除いてよい
└─ csv/            ← サンプルデータ（csv/server01/server01_sw01.csv など）。本番では不要（動作確認用に残してもよい）
```

`tools/`（サンプルCSV作成スクリプト）と `README.md` / `DEPLOY.md` は持ち込まなくても動きます。

3. 社内の持ち込み手順（媒体・ウイルスチェックなど）に従ってサーバーへ移す

---

## 2. サーバーの Tomcat の情報を確認する

PowerShell（管理者）で実行します。

### 2-1. Tomcat の場所（CATALINA_BASE）

```powershell
Get-ChildItem "HKLM:\SOFTWARE\Apache Software Foundation","HKLM:\SOFTWARE\WOW6432Node\Apache Software Foundation" -Recurse -ErrorAction SilentlyContinue | Where-Object PSChildName -eq Java | ForEach-Object { (Get-ItemProperty $_.PSPath).Options | Select-String catalina.base }
```

以下、出てきたパスを `$base` に入れて使います（例）。

```powershell
$base = "C:\Program Files\Apache Software Foundation\Tomcat 9.0"
```

### 2-2. ポート

```powershell
$p = (Get-CimInstance Win32_Service -Filter "Name='Tomcat9'").ProcessId; Get-NetTCPConnection -State Listen -OwningProcess $p | Select-Object LocalPort
```

### 2-3. 公開フォルダ（appBase）

```powershell
Select-String -Path "$base\conf\server.xml" -Pattern '<Host '
```

`appBase="webapps"` なら配置先は `$base\webapps\` です。

### 2-4. `traffic` という名前が空いているか

```powershell
Test-Path "$base\webapps\traffic"
```

`True` なら同名のアプリが既にあります。別の名前（例: `traffic-graph`）で配置してください（URL もその名前になります）。

---

## 3. 配置する

持ち込んだ `traffic-graph` フォルダの中身を `webapps\traffic\` にコピーします。
先にフォルダを作っておきます（ないままコピーすると、中身が正しくコピーされないことがあるため）。

```powershell
New-Item -ItemType Directory -Force "$base\webapps\traffic" | Out-Null
```

```powershell
Copy-Item -Recurse "D:\持ち込み\traffic-graph\*" "$base\webapps\traffic\"
```

Tomcat は `webapps` に置かれたフォルダを自動で公開するため、**再起動は不要**です（数秒待つ）。

---

## 4. CSV の場所を決める

### 方法A: CSV を `webapps\traffic\csv\` に出力する（簡単）

- CSVの出力先を `$base\webapps\traffic\csv\<サーバ名>\` にする（サーバごとにフォルダを分け、その中にSWごとのCSVを置く）
- `js\config.js` の `csvDir: 'csv/'` はそのまま
- 注意: アプリを更新するときに、持ち込んだサンプルの `csv\` で本番のCSVを上書きしないようにする（「9. アプリを更新するとき」）

### 方法B: CSV は今の場所のまま、Tomcat から見えるようにする（おすすめ）

アプリを入れ替えてもCSVに影響しないので、運用はこちらが安全です。

1. `$base\conf\Catalina\localhost\csvdata.xml` を新規作成（例: CSVが `D:\csv` にある場合）

```xml
<Context docBase="D:\csv" />
```

   `D:\csv` の中は `D:\csv\server01\server01_sw01.csv` のように、サーバ名のフォルダに分けて置きます。

2. `js\config.js` を変更

```js
csvDir: '/csvdata/',
```

3. Tomcat のサービス実行アカウントに、CSVフォルダの**読み取り権限**があるか確認
   （services.msc → Tomcat9 → 「ログオン」タブでアカウントを確認し、`D:\csv` のプロパティ → セキュリティ で権限を付与）

4. 通常は**数秒で自動的に反映**されます（Tomcat が `conf\Catalina\localhost\` の新しいファイルを自動で読み込むため）。
   反映されない場合だけ Tomcat を再起動します（管理者権限が必要）。

```powershell
Restart-Service Tomcat9
```

5. ブラウザで CSV が直接開けるか確認: `http://localhost:ポート/csvdata/server01/server01_sw01.csv`

---

## 5. 設定を実データに合わせる（`js\config.js`）

メモ帳などで編集します（保存時の文字コードは UTF-8）。

| 項目 | 設定する内容 |
|---|---|
| `servers` | サーバごとに `name`（= CSVフォルダの中のフォルダ名）と `switches`（SWの画面の名前 `name` と CSVファイル名 `file`。サーバごとに違ってよい） |
| `unit` | 値の単位（表示のみ） |
| `encoding` | CSVが Shift_JIS なら `'shift_jis'`（文字化けで判断） |
| `timeColumn` | 日時の列番号（0始まり。1列目なら 0） |
| `missingTokens` | 欠測を表す文字（`Nothing` 以外にもあれば追加） |
| `roundMinutes` | 測定時刻を何分単位に丸めて「同じ回」とみなすか（既定 60。±30分未満のずれなら同じ回）。測定時刻のずれが数分程度なら**変更不要** |

日時の書式が `2026/10/01 09:00:23`（秒あり）/ `2026/10/01 09:00` / `2026-10-01 09:00:00` のどれでもない場合は、`js\csv.js` の `parseTime()` の修正が必要です。

---

## 6. ファイアウォールを開ける（他のPCから見る場合）

ポートと、許可するネットワークは環境に合わせて変更してください。

```powershell
New-NetFirewallRule -DisplayName "Tomcat traffic-graph" -Direction Inbound -Protocol TCP -LocalPort 18080 -RemoteAddress 192.168.1.0/24 -Action Allow
```

既に Tomcat 用の許可ルールがある場合は不要です。

---

## 7. 動作確認

### サーバー上で

```powershell
(Invoke-WebRequest -UseBasicParsing http://localhost:18080/traffic/).StatusCode
```

`200` ならOK。

### ブラウザで（クライアントPCから）

`http://サーバー名:ポート/traffic/` を開き、次を確認します。

- [ ] 画面上部に「server01 / SW01: IF 30本 / 表示 ○時点（全 ○時点、最新 ○○）」と表示される
- [ ] 最初はグラフにIFが1本も出ておらず、「IFが選ばれていません」と案内が出る
- [ ] 「サーバ」のプルダウンで server01〜04 を選び、それぞれ表示が切り替わる（選んでいたIFは外れ、期間は最新から30日に戻る）
- [ ] 「SW」のプルダウンで SW01〜04 を切り替えると、そのSWのIFの一覧に変わる（サーバを変えるとSWの選択肢も変わる）
- [ ] SW01 で IF を追加 → SW02 に切り替えて IF を追加すると、「SW01 …」「SW02 …」の2本が1枚のグラフに並ぶ
- [ ] 並べた2本の点が、測定時刻のずれ（数秒〜数分）があっても同じ横位置に並ぶ（とびとびの点にならない）
- [ ] 「最新」の日時が、表示中のSWのCSVの最終行の日時（秒まで）と一致している
- [ ] IF一覧で、欠測の多いIFの「欠測」列に数が出ている
- [ ] グラフにマウスを乗せると縦線が出て、その時点の全部の線の値が吹き出しに出る
- [ ] 「IFを追加」の欄に IF名の一部を打つと候補が出て、「追加」（または Enter）でグラフに線が増える。札の × で1本ずつ、「全部外す」でまとめて外せる
- [ ] 開始日・終了日を変えると、グラフと表がその期間になる
- [ ] 「再読み込み」を押しても、選んでいたIFと期間はそのまま残る

---

## 8. うまくいかないとき

| 症状 | 原因と対処 |
|---|---|
| 「HTMLを直接開いているため…」 | ファイルをダブルクリックで開いている。`http://...` のURLで開く |
| 「CSVを取得できません … HTTP 404」 | CSVの場所かファイル名が違う。`config.js` の `csvDir` / `servers` の `name`・`switches` の `file` と、実際のURLをブラウザで直接開いて確認 |
| 「CSVを取得できません … HTTP 403 / 500」 | 方法Bで、サービスアカウントにCSVフォルダの読み取り権限がない |
| 日本語が文字化けする | `config.js` の `encoding` を `'shift_jis'` にする |
| 「データ行がありません」 | 日時の列番号（`timeColumn`）か日時の書式が合っていない |
| 「このブラウザでは表示できません」「非対応です」 | Internet Explorer や旧 Edge で開いている。Edge（Chromium版）か Chrome で開く。Edge のバージョンは「設定 → Microsoft Edge について」で確認 |
| 画面が真っ白で何も出ない | F12 → Console のエラーを確認（JSファイルが 404 になっていないか、など） |
| CSVを更新したのに古いまま | 画面の「再読み込み」ボタンを押す（CSVはキャッシュしない設定） |
| 再読み込みで「…IFが○本あったため、外しました」 | CSVからそのIFの列がなくなった、またはそのSWのCSVが読めなかった。CSVのヘッダー行とファイルを確認 |
| 別のSWのIFを並べると、線がつながらず点がとびとびになる | SWどうしの測定時刻のずれが `roundMinutes` の半分（既定なら30分）以上ある。`roundMinutes` を見直す |
| IF名を打っても候補が出ない | 古い Safari（12.1 より前）。IF名を正確に打てば追加できる |
| JSを更新したのに古いまま | ブラウザで Ctrl+F5（強制再読み込み） |

ログ: `$base\logs\` の `localhost_access_log.*.txt`（どのURLに何番が返ったか）と `catalina.*.log`

---

## 9. アプリを更新するとき

1. `js\config.js` をバックアップする（実データ用に変更済みのため）
2. 新しいファイルを上書きコピーする
   - 方法A（CSVを `webapps\traffic\csv\` に置いている）の場合は、持ち込んだ `csv\` フォルダは**コピーしない**（サンプルで本番のCSVを上書きしないため）
3. `js\config.js` をバックアップから戻す。新しい版で設定項目が増えていたら、新しい `config.js` から書き写す
   （例: `roundMinutes` は、別のSWのIFを並べる機能と一緒に増えた項目。ない古い `config.js` のままだとグラフが正しく出ない）
4. ブラウザで Ctrl+F5

## 10. 撤去するとき

```powershell
Remove-Item -Recurse "$base\webapps\traffic"
```

方法Bを使った場合は `$base\conf\Catalina\localhost\csvdata.xml` も削除します（数秒で公開が止まります）。CSV本体は消えません。
