// tools/_lib/survey.mjs (調査記録の読み込み) の単体テスト。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { parseFrontMatter, loadSurveyRecord, surveyRow } from './survey.mjs';

function withDir(files, fn) {
  const dir = mkdtempSync(join(tmpdir(), 'survey-test-'));
  try {
    for (const [name, body] of Object.entries(files)) writeFileSync(join(dir, name), body);
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const YAML = "code: '10443'\nhandle: x\nname_ja: X村\nnotes: 一次ソースは PDF。\nsurveyed_at: '2026-12-12'\n";
const README = '---\ncode: "10443"\nhandle: x\nname_ja: X村\nsurveyed_at: "2026-12-12"\n---\n\n# X村 調査記録\n\n一次ソースは PDF。\n';

test('front matter を分ける。無ければ null', () => {
  assert.deepEqual(parseFrontMatter('---\na: 1\n---\nbody\n'), { data: { a: 1 }, body: 'body\n' });
  assert.deepEqual(parseFrontMatter('---\na: 1\n---'), { data: { a: 1 }, body: '' });
  assert.equal(parseFrontMatter('# 見出しだけ\n'), null);
  assert.throws(() => parseFrontMatter('---\n- a\n---\n'), /mapping/);
});

test('旧形式 survey.yaml はファイルのとおり (キーの順も) 台帳の 1 件になる', () => {
  withDir({ 'survey.yaml': YAML }, (dir) => {
    const r = loadSurveyRecord(dir);
    assert.equal(r.format, 'yaml');
    assert.equal(r.data.code, '10443');
    assert.equal('notes' in r.data, false);
    assert.equal(r.notes, '一次ソースは PDF。');
    assert.deepEqual(Object.keys(surveyRow(r)), ['code', 'handle', 'name_ja', 'notes', 'surveyed_at']);
  });
});

test('新形式 README.md は front matter が項目、本文が notes になる', () => {
  withDir({ 'README.md': README }, (dir) => {
    const r = loadSurveyRecord(dir);
    assert.equal(r.format, 'readme');
    assert.deepEqual(r.data, { code: '10443', handle: 'x', name_ja: 'X村', surveyed_at: '2026-12-12' });
    assert.equal(r.notes, '# X村 調査記録\n\n一次ソースは PDF。');
    assert.equal(surveyRow(r).notes, r.notes);
  });
});

test('front matter の無い README.md は調査記録ではない', () => {
  withDir({ 'README.md': '# ただの説明\n' }, (dir) => assert.equal(loadSurveyRecord(dir), null));
  withDir({ 'README.md': '# ただの説明\n', 'survey.yaml': YAML }, (dir) => {
    assert.equal(loadSurveyRecord(dir).format, 'yaml');
  });
  withDir({}, (dir) => assert.equal(loadSurveyRecord(dir), null));
});

test('両方の形式がある・front matter に notes がある、はエラー', () => {
  withDir({ 'README.md': README, 'survey.yaml': YAML }, (dir) => {
    assert.throws(() => loadSurveyRecord(dir), /両方ある/);
  });
  withDir({ 'README.md': README.replace('surveyed_at', 'notes: x\nsurveyed_at') }, (dir) => {
    assert.throws(() => loadSurveyRecord(dir), /notes を書かない/);
  });
});
