# =====================================================================
# お試し用の簡易Webサーバー（Tomcat の代わり）
#
#   Windows に最初から入っている PowerShell だけで動く。インストール不要・ネット接続不要。
#   このフォルダ（traffic）の中身を http://localhost:8000/ で見られるようにする。
#
#   起動: serve.bat をダブルクリック（または PowerShell で .\tools\serve.ps1）
#   停止: このウィンドウで Ctrl+C、またはウィンドウを閉じる
#
#   ※ 自分のPCの中（localhost）からしか見られない。他のPCには公開されない。
#   ※ お試し専用。本番は Tomcat を使う。
# =====================================================================

param(
  [int]$Port = 8000,                              # 使うポート。使用中なら -Port 8001 などで変える
  [string]$Root = (Split-Path -Parent $PSScriptRoot)   # 公開するフォルダ（既定: tools の1つ上 = traffic）
)

# 公開フォルダの絶対パス。末尾に \ を付けておく（フォルダ外を見られないようにする判定で使う）
$Root = (Resolve-Path $Root).Path.TrimEnd('\') + '\'

# 拡張子 → ファイルの種類。ブラウザはこれを見て扱いを決める
#   特に .js は text/javascript でないと <script type="module"> が動かない
$mime = @{
  '.html' = 'text/html; charset=utf-8'
  '.js'   = 'text/javascript; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.csv'  = 'text/csv'
  '.md'   = 'text/plain; charset=utf-8'
  '.svg'  = 'image/svg+xml'
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
try {
  $listener.Start()
} catch {
  Write-Host "ポート $Port で起動できませんでした（他のソフトが使用中の可能性）。" -ForegroundColor Red
  Write-Host "別のポートを指定してください。例: .\tools\serve.ps1 -Port 8001"
  exit 1
}

Write-Host "公開フォルダ: $Root"
Write-Host "ブラウザで開く: http://localhost:$Port/" -ForegroundColor Green
Write-Host "停止するには Ctrl+C"
Write-Host ''

try {
  while ($listener.IsListening) {
    # リクエストを待つ。少しずつ待つことで Ctrl+C で止められるようにしている
    $task = $listener.GetContextAsync()
    while (-not $task.AsyncWaitHandle.WaitOne(200)) { }
    $ctx = $task.GetAwaiter().GetResult()
    $req = $ctx.Request
    $res = $ctx.Response

    # URL のパス → フォルダ内のファイルパス（/ で終わるなら index.html）
    $rel = [Uri]::UnescapeDataString($req.Url.AbsolutePath).TrimStart('/')
    if ($rel -eq '' -or $rel.EndsWith('/')) { $rel += 'index.html' }
    $full = [IO.Path]::GetFullPath((Join-Path $Root $rel))

    # 公開フォルダの外（../ など）や、存在しないファイルは 404
    if (-not $full.StartsWith($Root, [StringComparison]::OrdinalIgnoreCase) -or
        -not (Test-Path -LiteralPath $full -PathType Leaf)) {
      $res.StatusCode = 404
    } else {
      $bytes = [IO.File]::ReadAllBytes($full)
      $ext = [IO.Path]::GetExtension($full).ToLower()
      $res.ContentType = $(if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' })
      $res.Headers.Add('Cache-Control', 'no-store')   # 編集した内容がすぐ反映されるよう、キャッシュさせない
      $res.ContentLength64 = $bytes.Length
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
    }
    Write-Host ("{0:HH:mm:ss} {1} /{2}" -f (Get-Date), $res.StatusCode, $rel)
    $res.Close()
  }
} finally {
  $listener.Stop()
  Write-Host '停止しました。'
}
