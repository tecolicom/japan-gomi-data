// 町の調査記録 (収集日データの公開状況サーベイ) を読む。
//
// 調査記録は 2 つの形式のどちらかで置く (移行中。方針は docs/drafts/ の
// 「町ごとのファイルの管理方針」草案、PR #20):
//   - README.md   新形式。front matter に台帳の項目、本文 (Markdown) に調査記録
//   - survey.yaml 旧形式。項目と notes (1 本の文字列)
// survey.yaml を直接読まず、必ずこの関数を通す。スクリプトは形式を気にしなくてよい。
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as yamlParse } from 'yaml';

const FM_RE = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n([\s\S]*))?$/;

/** Markdown の文字列を front matter と本文に分ける。front matter が無ければ null。 */
export function parseFrontMatter(text) {
  const m = FM_RE.exec(text);
  if (!m) return null;
  const data = yamlParse(m[1]) ?? {};
  if (typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('front matter が mapping (key: value) ではない');
  }
  return { data, body: m[2] ?? '' };
}

/** 調査記録のファイル名。validate やメッセージで使う。 */
export const SURVEY_FILES = ['README.md', 'survey.yaml'];

/**
 * 町のディレクトリから調査記録を読む。
 * 返り値: { format: 'readme' | 'yaml', path, data, notes } または null (調査記録なし)。
 * - data は項目 (notes を含まない)。notes は旧形式なら notes の文字列、新形式なら Markdown 本文
 * - **両方の形式があればエラー。** どちらが正典か分からなくなるため。移すときは 1 コミットで
 *   README.md を足して survey.yaml を消す
 * - front matter の無い README.md は調査記録として扱わない (普通の説明文書を置いてもよい)
 * - front matter に notes を書いたらエラー (本文に書く)
 * 読めないときは throw する (YAML の構文エラーなど)。
 */
export function loadSurveyRecord(dir) {
  const readmePath = join(dir, 'README.md');
  const yamlPath = join(dir, 'survey.yaml');
  const readme = existsSync(readmePath) ? parseFrontMatter(readFileSync(readmePath, 'utf8')) : null;
  const hasYaml = existsSync(yamlPath);
  if (readme && hasYaml) {
    throw new Error('README.md (front matter あり) と survey.yaml が両方ある。調査記録はどちらか一方に置く');
  }
  if (readme) {
    const { notes, ...data } = readme.data;
    if (notes !== undefined) throw new Error('README.md の front matter に notes を書かない (本文に書く)');
    return { format: 'readme', path: readmePath, data, notes: readme.body.trim() };
  }
  if (hasYaml) {
    const parsed = yamlParse(readFileSync(yamlPath, 'utf8')) ?? {};
    const { notes, ...data } = parsed;
    return { format: 'yaml', path: yamlPath, data, notes: notes == null ? '' : String(notes), raw: parsed };
  }
  return null;
}

/**
 * 調査記録を、旧 survey.yaml を読んだときと同じ形の 1 件 (notes を含む) にする。台帳の生成用。
 * 旧形式はファイルのとおり (キーの順も変えない)。新形式は項目のあとに notes (本文) を置く。
 */
export function surveyRow(rec) {
  if (rec.raw) return rec.raw;
  return rec.notes ? { ...rec.data, notes: rec.notes } : { ...rec.data };
}
