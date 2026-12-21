# Tomcat がない環境でお試しする手順

Tomcat を入れていないPC（自分の作業PCなど）で、画面の動作を試すための手順です。
**インストール不要・インターネット接続不要・管理者権限不要**で動きます。

---

## なぜ Web サーバーが必要か

`index.html` をダブルクリックで開く（アドレスが `file:///...` になる）と、ブラウザの安全上の制限で

- CSV を `fetch` で読めない
- `<script type="module">`（JSファイルの分割読み込み）が動かない

ため、画面が表示されません。そこで、Tomcat の代わりに **PowerShell で小さな Web サーバー**を立てて `http://localhost:8000/` で開きます。

---

## 手順（PowerShell 版・おすすめ）

Windows に最初から入っている PowerShell だけで動きます。スクリプトは `tools\serve.ps1`（中身はコメント付きで読めます）。

1. `traffic-graph` フォルダを好きな場所にコピーする（例: `C:\work\traffic-graph`）
2. `tools\serve.bat` を**ダブルクリック**
3. 黒い画面に次のように出たら起動完了

```
公開フォルダ: C:\work\traffic-graph\
ブラウザで開く: http://localhost:8000/
停止するには Ctrl+C
```

4. ブラウザ（Edge / Chrome）で `http://localhost:8000/` を開く
   - 学習用ページ: `http://localhost:8000/steps/step1_fetch.html`
5. 終わったら黒い画面で **Ctrl+C**、またはウィンドウを閉じる

### PowerShell から直接起動する場合

```powershell
cd C:\work\traffic-graph
```

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\serve.ps1
```

ポートを変えるとき（8000 が使用中など）:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\serve.ps1 -Port 8001
```

> `-ExecutionPolicy Bypass` は「この1回だけスクリプトの実行を許可する」指定で、PCの設定は変わりません。
> 会社のポリシー（グループポリシー）でスクリプト実行自体が禁止されている場合は、下の「ほかの方法」を使ってください。

---

## 自分のCSVで試す

- `csv\` フォルダの中に、サーバ名のフォルダを作って自分のCSVを置く（例: `csv\myserver\myserver_sw01.csv` などSWごとに）
- `js\config.js` の `servers` にそのフォルダ名と、SWの名前・ファイル名（`switches`）を足し、`encoding` などを合わせる
- ブラウザで再読み込み（このサーバーはキャッシュさせないので、F5 で最新になります）

CSVを別の場所に置いたまま試したいときは、そのフォルダを丸ごと公開フォルダの中にコピーして `csvDir` を合わせるのが簡単です。

---

## ほかの方法（入っていれば）

どれも「フォルダを http で公開する」だけなので、結果は同じです。`traffic-graph` フォルダで実行してください。

| 入っているもの | コマンド | 開くURL |
|---|---|---|
| Python 3 | `python -m http.server 8000` | `http://localhost:8000/` |
| Node.js | `npx http-server -p 8000`（**ネット接続が必要**。閉域では不可） | `http://localhost:8000/` |
| Java（JDK 18以降） | `jwebserver -p 8000` | `http://localhost:8000/` |

閉域で確実なのは **PowerShell 版**か、Python / JDK が既に入っていればそれらです。

---

## うまくいかないとき

| 症状 | 対処 |
|---|---|
| 黒い画面がすぐ閉じる / 「ポート 8000 で起動できませんでした」 | 8000 番が使用中。`-Port 8001` などで起動し、URLも合わせる |
| 「このシステムではスクリプトの実行が無効」 | `serve.bat` から起動する（Bypass 指定付き）。それでも不可ならポリシーで禁止されている → Python / JDK の方法 |
| 「HTMLを直接開いているため…」 | アドレスが `file:///` になっている。`http://localhost:8000/` で開き直す |
| 「CSVを取得できません … 404」 | `csv\` にファイルがあるか、`config.js` のファイル名と一致しているか（黒い画面に 404 のログが出る） |
| 他のPCから見られない | 仕様。このサーバーは自分のPC（localhost）からのみ見られる。共有したい場合は Tomcat に配置する（[DEPLOY.md](DEPLOY.md)） |

---

## 注意

- **お試し専用**です。本番運用は Tomcat に配置してください（[DEPLOY.md](DEPLOY.md)）
- 公開されるのは `traffic-graph` フォルダの中だけです（フォルダの外は 404 になります）
- 黒い画面を閉じればサーバーも止まります。PC に何も残りません
