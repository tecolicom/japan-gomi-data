// 草案の試作 (未採用)。docs/drafts/2026-12-13-municipality-readme-draft.md の §4 を確かめるためのもの。
// 本実装するときは tools/_lib/survey.mjs に置き、scripts/ の読み手をここへ寄せる。
//
// 町の調査記録を、survey.yaml (旧形式) と README.md (front matter + Markdown 本文、新形式) の
// どちらからでも同じ形で読む。
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as yamlParse, stringify as yamlStringify } from 'yaml';

const FM_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

/** README.md の文字列を front matter と本文に分ける。front matter が無ければ null。 */
export function parseFrontMatter(text) {
  const m = FM_RE.exec(text);
  if (!m) return null;
  const data = yamlParse(m[1]) ?? {};
  if (typeof data !== 'object' || Array.isArray(data)) throw new Error('front matter が mapping ではない');
  return { data, body: m[2] };
}

/**
 * 町のディレクトリから調査記録を読む。
 * 返り値: { format: 'readme' | 'yaml', path, data, notes } または null (調査記録なし)。
 * - data は front matter (または survey.yaml) の項目。notes は含めない
 * - notes は旧形式なら notes の文字列、新形式なら Markdown 本文
 * - 両方の形式がある町はエラー (どちらが正典か分からなくなるため)
 * - front matter の無い README.md は調査記録として扱わない (普通の説明文書を置いてもよい)
 */
export function loadSurveyRecord(dir) {
  const readmePath = join(dir, 'README.md');
  const yamlPath = join(dir, 'survey.yaml');
  let readme = null;
  if (existsSync(readmePath)) readme = parseFrontMatter(readFileSync(readmePath, 'utf8'));
  const hasYaml = existsSync(yamlPath);
  if (readme && hasYaml) throw new Error(`${dir}: README.md (front matter) と survey.yaml が両方ある`);
  if (readme) {
    const { notes, ...data } = readme.data;
    if (notes !== undefined) throw new Error(`${readmePath}: front matter に notes を書かない (本文に書く)`);
    return { format: 'readme', path: readmePath, data, notes: readme.body.trim() };
  }
  if (hasYaml) {
    const { notes, ...data } = yamlParse(readFileSync(yamlPath, 'utf8')) ?? {};
    return { format: 'yaml', path: yamlPath, data, notes: notes == null ? '' : String(notes) };
  }
  return null;
}

/** 台帳 (docs/triage) 用の 1 行。今の survey.yaml を読んだときと同じ形 (notes を含む) にする。 */
export function toTriageRow(rec) {
  return rec.notes ? { ...rec.data, notes: rec.notes } : { ...rec.data };
}

// 機械変換で本文を作るときの見出し。人が直すまでの仮置き。
const MECH_HEADING = '## 調査メモ (survey.yaml の notes から機械変換。見出しを付けて整理する)';

/** survey.yaml の文字列 → README.md の文字列 (機械変換)。項目の順序と値は変えない。 */
export function surveyYamlToReadme(text) {
  const { notes, ...data } = yamlParse(text) ?? {};
  const fm = yamlStringify(data, { lineWidth: 0 }).trimEnd();
  // 文の終わり (「。」) で改行する。括弧の中では改行しない (SKILL.md の notes の書き方と同じ)。
  const body = notes == null ? '' : splitSentences(String(notes)).join('\n');
  const title = `# ${data.name_ja ?? data.handle} 調査記録`;
  return `---\n${fm}\n---\n\n${title}\n\n${MECH_HEADING}\n\n${body}\n`;
}

function splitSentences(s) {
  const out = [];
  let cur = '', depth = 0;
  for (const ch of s.replace(/\s*\n\s*/g, ' ')) {
    cur += ch;
    if ('(（「『【'.includes(ch)) depth++;
    else if (')）」』】'.includes(ch)) depth = Math.max(0, depth - 1);
    else if (ch === '。' && depth === 0) { out.push(cur.trim()); cur = ''; }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
