// ページの見出しで、コース名の前に小さく出す番号。出さないときは ''。
// course の値には、自治体の番号 (1、A-1) と、収録のときに付けた記号 (kurabuchi-mo-th-we1) が混ざっている。
//   1. 同じ自治体に同じ名前のコースがあれば、見分けるために必ず出す
//   2. 記号は出さない (数字と大文字だけの 3 字までを番号とみなす)
//   3. 名前が「対象地区1」「A地区」のように番号に短い言葉を足しただけなら、二重になるので出さない
const fold = (s) => s.normalize('NFKC').toLowerCase();
export function courseNo(course, name, names) {
  if (!name) return '';
  if (names.filter((n) => n === name).length > 1) return course;
  if (!/^[0-9A-Z-]{1,3}$/.test(course)) return '';
  const [before, after] = fold(name).split(fold(course)), rest = `${before}${after ?? ''}`;
  const inName = after !== undefined && !/\d/.test(rest) && rest.length <= 4;
  return inName ? '' : course;
}
