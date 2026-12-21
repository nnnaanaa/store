// =====================================================================
// STEP1: CSVをそのまま表示する
//   fetch() でサーバー上のCSVを取ってきて、先頭5行を画面に出すだけ
// =====================================================================

// fetch() はファイルの取得を「待つ」必要があるので async 関数の中で await を使う
async function main() {
  const out = document.getElementById('out');
  try {
    const res = await fetch('../csv/server01/server01_sw01.csv', { cache: 'no-store' });

    // 404 などのとき res.ok は false になる
    if (!res.ok) {
      out.textContent = '取得失敗: HTTP ' + res.status;
      return;
    }

    const text = await res.text();
    const lines = text.split(/\r?\n/);       // 改行で行に分ける
    out.textContent =
      '全部で ' + lines.length + ' 行\n\n' + lines.slice(0, 5).join('\n');
  } catch (e) {
    // HTMLをダブルクリックで開いた（file://）場合などはここに来る
    out.textContent = 'エラー: ' + e.message + '\n→ Tomcat 経由（http://...）で開いているか確認';
  }
}
main();

// ▼ やってみよう
//   1. ファイル名を存在しない名前に変えて、どんなメッセージになるか見る
//   2. lines.slice(0, 5) を lines.slice(-3) にして、末尾（最新）の行を見る
