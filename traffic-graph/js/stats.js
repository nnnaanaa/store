// =====================================================================
// 集計（平均・最大・欠測数など）
//   ポイント: 欠測（null）は「0」ではない。平均や最大の計算からは除外する。
//   0 として足してしまうと、平均が実際より低く見えてしまう。
// =====================================================================

// values: [334, null, 512, ...]（1つのIFの時系列）
export function summarize(values) {
  const nums = values.filter(v => v !== null);   // 欠測を除いた「本当にある値」だけ
  const sum = nums.reduce((acc, v) => acc + v, 0);

  // 最新値: 後ろから見て最初に見つかった値（最新が欠測なら1つ前の値）
  let latest = null;
  for (let i = values.length - 1; i >= 0; i--) {
    if (values[i] !== null) { latest = values[i]; break; }
  }

  return {
    count: nums.length,                         // 値がある点の数
    missing: values.length - nums.length,       // 欠測の数
    avg: nums.length ? sum / nums.length : null, // 1つも値がなければ null
    max: nums.length ? Math.max(...nums) : null,
    latest,
  };
}

// rows の中から、IF番号 index の値だけを取り出す
export function seriesOf(rows, index) {
  return rows.map(r => r.values[index]);
}
