# Tomcat 9（Windows サービス）: 動作ポートと HTML 配置ディレクトリの確認方法

PowerShell で実行する。サービス名は `Tomcat9` を前提とする。

## 0. サービス名の確認

```powershell
Get-Service *tomcat*
```

## 1. CATALINA_BASE（Tomcat の設定・公開フォルダの基準）を調べる

レジストリの場所は環境により `WOW6432Node` の有無が異なるため、両方を探す。

```powershell
Get-ChildItem "HKLM:\SOFTWARE\Apache Software Foundation","HKLM:\SOFTWARE\WOW6432Node\Apache Software Foundation" -Recurse -ErrorAction SilentlyContinue | Where-Object PSChildName -eq Java | ForEach-Object { (Get-ItemProperty $_.PSPath).Options | Select-String catalina.base }
```

出力例: `-Dcatalina.base=C:\Program Files\Apache Software Foundation\Tomcat 9.0`

GUI で見る場合: `<Tomcatフォルダ>\bin\Tomcat9w.exe` → 「Java」タブ → Java Options

サービスの実行ファイルからおおよその場所を知る:

```powershell
(Get-CimInstance Win32_Service -Filter "Name='Tomcat9'").PathName
```

以降、`$base` を CATALINA_BASE とする。

```powershell
$base = "C:\Program Files\Apache Software Foundation\Tomcat 9.0"
```

## 2. 動作ポートを調べる

### 2-1. 設定ファイルから

```powershell
Select-String -Path "$base\conf\server.xml" -Pattern '<Connector port="\d+"'
```

- コメント（`<!-- -->`）内の Connector もヒットするので注意。初期状態の 8443 はコメントアウトされている。
- `<Server port="8005" ...>` は停止用ポート（-1 なら無効）。ブラウザ用ではない。

### 2-2. 実際に LISTEN しているポートから

```powershell
$p = (Get-CimInstance Win32_Service -Filter "Name='Tomcat9'").ProcessId; Get-NetTCPConnection -State Listen -OwningProcess $p | Select-Object LocalAddress,LocalPort
```

### 2-3. サーバー全体の使用中ポート一覧（空きポート探し用）

```powershell
Get-NetTCPConnection -State Listen | Sort-Object LocalPort | Select-Object LocalPort,OwningProcess,@{n='Process';e={(Get-Process -Id $_.OwningProcess).ProcessName}} -Unique
```

## 3. HTML を配置するディレクトリを調べる

### 3-1. appBase を確認

```powershell
Select-String -Path "$base\conf\server.xml" -Pattern '<Host '
```

`appBase="webapps"` なら公開フォルダは **`$base\webapps\`**（appBase は CATALINA_BASE からの相対パス）。

| 置き場所 | URL |
|---|---|
| `webapps\graph\index.html` | `http://サーバー:ポート/graph/` |
| `webapps\ROOT\index.html` | `http://サーバー:ポート/` |

### 3-2. webapps 以外を公開している設定（Context）の確認

```powershell
Get-ChildItem "$base\conf\Catalina\localhost" -ErrorAction SilentlyContinue
```

```powershell
Select-String -Path "$base\conf\server.xml","$base\conf\Catalina\localhost\*.xml" -Pattern 'docBase' -ErrorAction SilentlyContinue
```

`<Context docBase="D:\xxx" />` があれば、そのフォルダも公開されている（URL はファイル名 or `path` 属性）。

## 4. 動作確認

```powershell
(Invoke-WebRequest -UseBasicParsing http://localhost:<ポート>/graph/).StatusCode
```

200 なら OK。うまくいかない時は `$base\logs\` の `catalina.*.log` / `localhost_access_log.*.txt` を見る。
