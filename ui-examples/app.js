// =====================================================================
// Selection UI Examples（選択UIの実装例集）
//   index.html の各例（A1〜C3）に対応する関数を、同じ名前で並べている。
//   どの例も「① 選択肢を用意する → ② 変更を受け取る → ③ 選ばれた値を読む」の3つでできている。
// =====================================================================

// JavaScript の基本（このファイルで使うもの）:
//   const 名前 = 値  … 名前を付けて値をしまう（あとから入れ直せない）。let は入れ直せる
//   function 名前() { … } … 処理をまとめて名前を付けたもの（関数）。名前() で呼ぶ
//   () => { … }      … アロー関数。短く書く関数。const update = () => { … } は「update という名前の関数」
//   `…${値}…`        … テンプレート文字列。` ` で囲んだ文字の中に ${ } で値を埋め込める
//   条件 ? A : B     … 条件が正しければ A、違えば B
//   [ ]（配列）      … 値を順番に並べたもの。配列[0] が先頭（番号は 0 から）
//   { 名前: 値 }     … オブジェクト。名前を付けた値のまとまり。d.label のように「.名前」で取り出す
//   部品.addEventListener('change', 関数) … その部品で操作が起きたときに、関数を呼んでもらう
//
// document.getElementById('id名') … HTML の中から、その id の部品を探して取り出す
// .remove() … その部品を画面から取り除く
// ここまで実行できた = 対応ブラウザなので、「非対応」の表示を消す
document.getElementById('unsupported').remove();

// ===== 例で使うデータ =====
// 機器の一覧: 画面に出す名前（label）と、プログラムで使う値（file）を分けて持つ
//   [{ … }, { … }] … オブジェクトを並べた配列。DEVICES[0].label は '機器1'
const DEVICES = [
  { label: '機器1', file: 'device1.csv' },
  { label: '機器2', file: 'device2.csv' },
  { label: '機器3', file: 'device3.csv' },
  { label: '機器4', file: 'device4.csv' },
];

// IF名の一覧（Gi1/0/1 〜 Gi1/0/30）
//   for (let i = 1; i <= 30; i++) … i を 1 から 30 まで 1 ずつ増やして繰り返す（i++ は「1 足す」）
//   .push(値) … 配列の最後に値を足す。'Gi1/0/' + i は文字と数をつないだ文字（'Gi1/0/1' など）
const IFACES = [];
for (let i = 1; i <= 30; i++) IFACES.push('Gi1/0/' + i);

// 「選択中: ○○」を表示する小道具
//   textContent … 部品の中の文字を入れ替える（ただの文字として入るので、記号が入っても安全）
function show(id, text) {
  document.getElementById(id).textContent = text;
}

// =====================================================================
// A. プルダウン（<select>）
// =====================================================================

// ---------------------------------------------------------------------
// A1. HTMLに直接書いた選択肢を読むだけ
//   select.value           … 選ばれた <option> の value
//   select.options[i].text … 表示されている文字
//   select.selectedIndex   … 何番目が選ばれているか（0始まり）
// ---------------------------------------------------------------------
function exampleA1() {
  const sel = document.getElementById('a1');
  // update … 「今の選択を読んで表示する」関数。選択が変わったときと、最初の1回の両方で呼ぶ
  const update = () => {
    const opt = sel.options[sel.selectedIndex];
    show('a1-out', `${opt.text}（value = ${sel.value}、${sel.selectedIndex}番目）`);
  };
  sel.addEventListener('change', update);   // 選択が変わったら
  update();                                 // 最初の状態も表示
}

// ---------------------------------------------------------------------
// A2. 文字列を組み立てて innerHTML に入れる
//   長所: 短い。 短所: 名前に < > & " があると、HTMLとして解釈されて崩れる
//   （CSVのIF名のように、自分で中身を決められない文字を入れるときは A3 が安全）
// ---------------------------------------------------------------------
function exampleA2() {
  const sel = document.getElementById('a2');
  // IFACES.map((name, i) => …) … IF名を1つずつ name、番号（0から）を i として受け取り、'<option…>' の文字に変える
  // .join('') … 配列をつないで1つの文字にする。innerHTML に入れると HTML として解釈され、選択肢になる
  sel.innerHTML = IFACES
    .map((name, i) => `<option value="${i + 1}">${name}</option>`)   // 値は列番号にしておく
    .join('');
  // () => show(…) … 「呼ばれたら show を実行する」関数をその場で作って渡している
  sel.addEventListener('change', () => show('a2-out', `${sel.options[sel.selectedIndex].text}（列番号 ${sel.value}）`));
  show('a2-out', `${sel.options[0].text}（列番号 ${sel.value}）`);
}

// ---------------------------------------------------------------------
// A3. new Option(表示文字, 値) で1つずつ作って追加する
//   文字は「ただの文字」として扱われるので、どんな記号が入っても安全
//   （document.createElement('option') ＋ textContent でも同じことができる）
// ---------------------------------------------------------------------
function exampleA3() {
  const sel = document.getElementById('a3');
  sel.length = 0;                                   // 既存の選択肢を全部消す（作り直すとき用）
  // .forEach((name, i) => { … }) … 配列の中身を1つずつ取り出して繰り返す（map と違い、新しい配列は作らない）
  // String(数) … 数を文字にする（選択肢の値は文字で持つため）
  IFACES.forEach((name, i) => {
    sel.add(new Option(name, String(i + 1)));       // 末尾に追加
  });
  sel.add(new Option('記号<テスト>&"', '99'));       // 記号入りの名前もそのまま表示される
  sel.addEventListener('change', () => show('a3-out', `${sel.options[sel.selectedIndex].text}（値 ${sel.value}）`));
  show('a3-out', `${sel.options[0].text}（値 ${sel.value}）`);
}

// ---------------------------------------------------------------------
// A4. 表示名と値を分けたデータから作り、最初に選ぶものもデータで決める
//   new Option(表示, 値, 既定で選択, 今選択) の3・4番目で初期選択を指定できる
//   （作ったあとに sel.value = '値' としても同じ）
// ---------------------------------------------------------------------
function exampleA4() {
  const sel = document.getElementById('a4');
  const initial = 'device2.csv';                    // 最初に選んでおく値
  DEVICES.forEach(d => {
    // === … 等しいか。d.file が 'device2.csv' なら true、違えば false が isInitial に入る
    const isInitial = d.file === initial;
    sel.add(new Option(d.label, d.file, isInitial, isInitial));
  });
  const update = () => {
    // 値（ファイル名）から元のデータを探し直す。表示名・値以外の情報も持たせられる
    //   .find(条件) … 条件に合う最初の1つを返す
    const d = DEVICES.find(x => x.file === sel.value);
    show('a4-out', `${d.label} → 読み込むファイル: ${d.file}`);
  };
  sel.addEventListener('change', update);
  update();
}

// ---------------------------------------------------------------------
// A5. <optgroup label="見出し"> の中に <option> を入れてグループ分け
//   値を「機器番号:列番号」のように2つ組み合わせると、1つの選択で両方が分かる
// ---------------------------------------------------------------------
function exampleA5() {
  const sel = document.getElementById('a5');
  DEVICES.forEach((d, di) => {
    // document.createElement('タグ名') … 新しい部品を作る（appendChild で追加するまで画面には出ない）
    const group = document.createElement('optgroup');
    group.label = d.label;                          // 見出し（選べない）
    //   slice(0, 5) … 0番目から5番目の手前まで（先頭5つ）を取り出す
    IFACES.slice(0, 5).forEach((name, i) => {       // 例なので各機器5本だけ
      group.appendChild(new Option(`${d.label} / ${name}`, `${di}:${i + 1}`));
    });
    sel.appendChild(group);
  });
  const update = () => {
    // '1:3'.split(':') → ['1', '3']。const [a, b] = 配列 で、1つ目を a、2つ目を b に入れる（分割代入）
    const [deviceIndex, col] = sel.value.split(':');   // 値を2つに分ける
    show('a5-out', `${DEVICES[deviceIndex].file} の ${col}列目`);
  };
  sel.addEventListener('change', update);
  update();
}

// ---------------------------------------------------------------------
// A6. 連動プルダウン: 1つ目が変わったら、2つ目の選択肢を作り直す
//   実際のグラフ画面では、2つ目を作るデータはCSVのヘッダー（fetch して読む）
// ---------------------------------------------------------------------
function exampleA6() {
  const devSel = document.getElementById('a6-device');
  const ifSel = document.getElementById('a6-iface');
  DEVICES.forEach(d => devSel.add(new Option(d.label, d.file)));

  // 機器ごとにIFの数が違う、という想定のダミーデータ（機器1:8本, 機器2:16本, ...）
  //   findIndex … 条件に合うものが何番目か（0から）。機器1 は 0 × 8 + 8 = 8本、機器2 は 16本 …
  const ifCountOf = file => DEVICES.findIndex(d => d.file === file) * 8 + 8;

  const rebuildIfaces = () => {
    const keep = ifSel.value;                       // 今選んでいる値を覚えておく
    // length = 0 … 選択肢を全部消す
    ifSel.length = 0;
    for (let i = 1; i <= ifCountOf(devSel.value); i++) ifSel.add(new Option('Gi1/0/' + i, String(i)));
    // 前と同じ値が新しい選択肢にもあれば選び直す（なければ先頭のまま）
    //   [...ifSel.options] … 選択肢の一覧を普通の配列にする（「...」でばらして [ ] に並べ直す）
    //   .some(条件) … 1つでも条件に合えば true
    if ([...ifSel.options].some(o => o.value === keep)) ifSel.value = keep;
    update();
  };
  // update は rebuildIfaces より後に書いてあるが、呼ばれるのは最後の rebuildIfaces() のときなので問題ない
  const update = () => show('a6-out',
    `${devSel.options[devSel.selectedIndex].text} の ${ifSel.options[ifSel.selectedIndex].text}（IF ${ifSel.length}本中）`);

  devSel.addEventListener('change', rebuildIfaces);   // 1つ目が変わったら2つ目を作り直す
  ifSel.addEventListener('change', update);           // 2つ目が変わったら表示だけ
  rebuildIfaces();
}

// ---------------------------------------------------------------------
// A7. multiple: 選ばれた全部を読むには selectedOptions（選ばれた option の一覧）を使う
// ---------------------------------------------------------------------
function exampleA7() {
  const sel = document.getElementById('a7');
  //   i < 2 … i が 0 か 1 のとき true（先頭2つを最初から選んでおく）
  IFACES.slice(0, 10).forEach((name, i) => sel.add(new Option(name, String(i + 1), i < 2, i < 2)));  // 先頭2つを選択
  const update = () => {
    // selectedOptions … 選ばれている option の一覧。配列にしてから、表示文字だけの配列に変える
    const names = [...sel.selectedOptions].map(o => o.text);
    show('a7-out', names.length > 0 ? names.join(', ') : 'なし');
  };
  sel.addEventListener('change', update);
  update();
}

// =====================================================================
// B. プルダウン以外で1つ選ぶ
// =====================================================================

// ---------------------------------------------------------------------
// B1. ラジオボタン: 同じ name のうち、チェックされているもの（:checked）を探す
//   1つずつにイベントを付けず、まとめている親（div）で change を受け取る（イベント委譲）
// ---------------------------------------------------------------------
function exampleB1() {
  const group = document.getElementById('b1');
  const update = () => {
    // querySelector('CSSと同じ書き方') … 条件に合う最初の部品を探す
    //   input[name="b1-range"]:checked … name が b1-range の input のうち、チェックされているもの
    const checked = group.querySelector('input[name="b1-range"]:checked');
    show('b1-out', checked.value === '0' ? '全期間' : `直近 ${checked.value} 日`);
  };
  group.addEventListener('change', update);
  update();
}

// ---------------------------------------------------------------------
// B2. ボタンを並べてタブのように使う
//   選ばれているボタンに aria-pressed="true" を付け、CSS でそれを塗りつぶす
//   （aria-pressed は「押された状態」を読み上げソフトにも伝える標準の属性）
// ---------------------------------------------------------------------
function exampleB2() {
  const box = document.getElementById('b2');
  // let … ボタンを押すたびに入れ直すので const ではなく let
  let current = DEVICES[0].file;                    // 今選ばれている値（状態）

  const render = () => {
    box.textContent = '';                           // 作り直す
    DEVICES.forEach(d => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = d.label;
      // dataset.file … HTML の data-file="…" という属性になる。クリックされたとき、どの機器かを知るため
      btn.dataset.file = d.file;                    // data-file 属性に値を持たせる
      // setAttribute(名前, 値) … 属性を付ける。String(true) は 'true' という文字
      btn.setAttribute('aria-pressed', String(d.file === current));
      box.appendChild(btn);
    });
    show('b2-out', current);
  };

  // ボタンは作り直されるので、親でまとめてクリックを受け取る（イベント委譲）
  // e … 起きた操作の情報。e.target は実際にクリックされた部品
  box.addEventListener('click', e => {
    // closest('button') … クリックされた所から親をたどって、一番近い <button> を探す（なければ null）
    const btn = e.target.closest('button');
    if (!btn) return;                               // ボタン以外（隙間）のクリックは無視
    current = btn.dataset.file;                     // 状態を変える → 描き直す
    render();
  });
  render();
}

// ---------------------------------------------------------------------
// B3. <datalist>: 入力欄の候補を出す。打った文字が候補にあるかは自分で確かめる
//   input イベント … 1文字打つたびに起きる
// ---------------------------------------------------------------------
function exampleB3() {
  const input = document.getElementById('b3');
  const list = document.getElementById('b3-list');
  IFACES.forEach(name => {
    const opt = document.createElement('option');
    opt.value = name;
    list.appendChild(opt);
  });
  const update = () => {
    // .trim() … 前後の空白を取る
    const text = input.value.trim();
    // return 関数() … その関数を呼んでから、ここで終わる
    if (text === '') return show('b3-out', '（未入力）');
    // indexOf(値) … 配列の何番目にあるか（0から）
    const col = IFACES.indexOf(text);               // 候補の中にあるか（なければ -1）
    show('b3-out', col >= 0 ? `${text}（列番号 ${col + 1}）` : `「${text}」は候補にありません`);
  };
  input.addEventListener('input', update);
  update();
}

// =====================================================================
// C. 数・範囲・複数を選ぶ
// =====================================================================

// ---------------------------------------------------------------------
// C1. スライダー: value は「文字」なので Number() で数にする
//   input  … 動かしている間ずっと起きる（表示の更新向き）
//   change … 指を離したときだけ起きる（重い処理＝グラフの描き直し向き）
// ---------------------------------------------------------------------
function exampleC1() {
  const range = document.getElementById('c1');
  const update = () => {
    // Number('30') → 30（文字を数にする）。文字のまま + すると '30' + 1 = '301' になってしまう
    const days = Number(range.value);
    show('c1-out', `直近 ${days} 日（1日2回なら ${days * 2} 件）`);
  };
  range.addEventListener('input', update);
  update();
}

// ---------------------------------------------------------------------
// C2. 日付: value は 'YYYY-MM-DD' の文字。この形は文字のまま大小比較できる
// ---------------------------------------------------------------------
function exampleC2() {
  const from = document.getElementById('c2-from');
  const to = document.getElementById('c2-to');
  const update = () => {
    // ! … 否定（空の文字は「偽」扱いなので、!from.value は「開始日が空なら」）。|| … または
    if (!from.value || !to.value) return show('c2-out', '日付を入れてください');
    if (from.value > to.value) return show('c2-out', '開始日が終了日より後になっています');
    // 日数を数えるときは Date にして引き算（ミリ秒）→ 1日のミリ秒で割る
    //   1日のミリ秒 = 24時間 × 60分 × 60秒 × 1000ミリ秒。開始日も含めるので + 1
    const days = (new Date(to.value) - new Date(from.value)) / (24 * 60 * 60 * 1000) + 1;
    show('c2-out', `${from.value} 〜 ${to.value}（${days}日間）`);
  };
  from.addEventListener('change', update);
  to.addEventListener('change', update);
  update();
}

// ---------------------------------------------------------------------
// C3. チェックボックス: 選ばれた数が上限になったら、残りを disabled にする
// ---------------------------------------------------------------------
function exampleC3() {
  const box = document.getElementById('c3');
  // 全部大文字の名前 … 「変えない決まった値（定数）」だと分かるようにする慣習
  const MAX = 3;
  IFACES.forEach((name, i) => {
    const label = document.createElement('label');
    const check = document.createElement('input');
    // 作った <input> を type = 'checkbox' でチェックボックスにする
    check.type = 'checkbox';
    check.value = String(i + 1);
    const text = document.createElement('span');    // 文字は span に入れて、CSS で薄くできるようにする
    text.textContent = ' ' + name;
    label.appendChild(check);
    label.appendChild(text);
    box.appendChild(label);
  });

  const update = () => {
    // querySelectorAll … 条件に合う部品を全部探す。[... ] で普通の配列にする（filter などを使うため）
    const checks = [...box.querySelectorAll('input[type="checkbox"]')];
    // .filter(条件) … 条件に合うものだけを残した新しい配列。c.checked はチェックが付いていれば true
    const selected = checks.filter(c => c.checked);
    // 上限に達したら、選ばれていないものを選べなくする（達していなければ全部選べる）
    //   「チェックが付いていない」かつ（&&）「もう上限まで選んでいる」なら disabled（選べない）にする
    checks.forEach(c => { c.disabled = !c.checked && selected.length >= MAX; });
    const names = selected.map(c => IFACES[Number(c.value) - 1]);
    show('c3-out', `${names.length}/${MAX}: ${names.length > 0 ? names.join(', ') : 'なし'}`);
  };
  box.addEventListener('change', update);           // まとめて受け取る（イベント委譲）
  update();
}

// ===== 全部の例を動かす =====
// 関数は作っただけでは動かないので、ここで全部を1回ずつ呼ぶ
exampleA1(); exampleA2(); exampleA3(); exampleA4(); exampleA5(); exampleA6(); exampleA7();
exampleB1(); exampleB2(); exampleB3();
exampleC1(); exampleC2(); exampleC3();
