// =====================================================================
// 集計（平均・最大・欠測数など）
//   ポイント: 欠測（null）は「0」ではない。平均や最大の計算からは除外する。
//   0 として足してしまうと、平均が実際より低く見えてしまう。
// =====================================================================

// values: [334, null, 512, ...]（1つのIFの時系列）
// 返す値: { count: 値がある数, missing: 欠測の数, avg: 平均, max: 最大, latest: 最新 }
//   例: [100, null, 300] → { count: 2, missing: 1, avg: 200, max: 300, latest: 300 }
export function summarize(values) {
  // 欠測を除いた「本当にある値」だけ
  //   .filter(v => v !== null) … null でないものだけを残した新しい配列を作る（元の values は変わらない）
  const nums = values.filter(v => v !== null);

  // 合計: .reduce((acc, v) => acc + v, 0) … 0 から始めて、値を1つずつ acc（合計の途中経過）に足していく
  //   [100, 300] なら 0 + 100 = 100 → 100 + 300 = 400
  const sum = nums.reduce((acc, v) => acc + v, 0);

  // 最新値: 後ろから見て最初に見つかった値（最新が欠測なら1つ前の値）
  //   i は「最後の番号（length − 1）」から 0 まで、1つずつ減らしていく（i--）
  let latest = null;
  for (let i = values.length - 1; i >= 0; i--) {
    if (values[i] !== null) { latest = values[i]; break; }   // break … 見つかったらループを抜ける
  }

  return {
    count: nums.length,                         // 値がある点の数
    missing: values.length - nums.length,       // 欠測の数（全部の数 − 値がある数）
    // nums.length ? A : B … 値が1つ以上あれば A、0個（0 は「偽」扱い）なら B
    avg: nums.length ? sum / nums.length : null, // 1つも値がなければ null
    // Math.max(...nums) … 「...」は配列をばらして並べる書き方。Math.max(100, 300) と同じになる
    max: nums.length ? Math.max(...nums) : null,
    latest,                                     // latest: latest の省略形
  };
}

// rows の中から、IF番号 index の値だけを取り出す
//   例: rows = [{ values: [1, 2] }, { values: [3, 4] }]、index = 1 → [2, 4]
export function seriesOf(rows, index) {
  return rows.map(r => r.values[index]);
}
