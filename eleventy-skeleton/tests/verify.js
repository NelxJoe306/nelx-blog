'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const SCRATCH = path.join(ROOT, '.verification');
const baseEnv = { ...process.env };
for (const key of ['DEMO_MODE', 'BUILDER_FIXTURE', 'VERIFICATION_MODE', 'SITE_URL']) delete baseEnv[key];
let checks = 0;
let previewSnapshot;
function pass(message) { checks++; console.log(`PASS ${message}`); }
function command(executable, args, env = {}, success = true) {
  // Regular local files retain child console output in constrained sandboxes
  // where anonymous stdout/stderr pipes may not flush reliably.
  fs.mkdirSync(SCRATCH, { recursive: true });
  assert.ok(!fs.lstatSync(SCRATCH).isSymbolicLink(), 'Verification scratch cannot be a symlink');
  const stdoutPath = path.join(SCRATCH, '.command-stdout');
  const stderrPath = path.join(SCRATCH, '.command-stderr');
  const stdout = fs.openSync(stdoutPath, 'w'), stderr = fs.openSync(stderrPath, 'w');
  let result;
  try {
    result = spawnSync(executable, args, { cwd: ROOT, env: { ...baseEnv, ...env }, stdio: ['ignore', stdout, stderr] });
  } finally { fs.closeSync(stdout); fs.closeSync(stderr); }
  result.stdout = fs.readFileSync(stdoutPath, 'utf8');
  result.stderr = fs.readFileSync(stderrPath, 'utf8');
  if (result.error) throw result.error;
  if (success) assert.equal(result.status, 0, `${executable} ${args.join(' ')}\n${result.stdout}\n${result.stderr}`);
  return result;
}
function paths(base) {
  return fs.readdirSync(base, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1)
    .flatMap(item => item.isDirectory() ? paths(path.join(base, item.name)) : [path.join(base, item.name)]);
}
function snapshot(base) {
  return Object.fromEntries(paths(base).map(file => [path.relative(base, file), crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')]));
}
function bytes(base) { return paths(base).map(file => fs.readFileSync(file).toString('utf8')).join('\n'); }
function read(base, name) { return fs.readFileSync(path.join(base, name), 'utf8'); }
function recentSection(html) {
  const section = /<section\b[^>]*\bid="recent"[^>]*>([\s\S]*?)<\/section>/.exec(html);
  assert.ok(section, 'Homepage must have a distinct recent section');
  assert.match(section[0], /aria-labelledby="recent-heading"/);
  assert.match(section[1], /<h2 id="recent-heading">最近文章<\/h2>/);
  return section[1];
}
function hrefs(html) { return [...html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map(match => match[1]); }
function verifyLinks(base, report = false) {
  const result = command('python3', ['tests/design-check.py', path.relative(ROOT, base), ...(report ? ['--report'] : [])]);
  process.stdout.write(result.stdout);
}
function caseRoot(name) { return path.join(SCRATCH, name); }
function contentFile(name, type, slug) { return path.join(caseRoot(name), 'content', type, slug + '.md'); }
function makeCase(name, mutate = () => {}) {
  fs.mkdirSync(SCRATCH, { recursive: true });
  const root = caseRoot(name);
  fs.rmSync(root, { recursive: true, force: true });
  fs.mkdirSync(root);
  fs.writeFileSync(path.join(root, '.fixture'), 'ISOLATED TEST FIXTURE ONLY\n');
  fs.cpSync(path.join(__dirname, 'fixtures/content'), path.join(root, 'content'), { recursive: true });
  mutate(root);
  return path.join(root, 'dist');
}
function fixtureBuild(name, extra = {}, success = true) {
  const result = command(process.execPath, ['scripts/build.js'], { BUILDER_FIXTURE: name, VERIFICATION_MODE: '1', ...extra }, success);
  if (previewSnapshot) assert.deepEqual(snapshot(path.join(ROOT, 'dist')), previewSnapshot, 'Every fixture build must leave the normal preview untouched');
  return result;
}
function edit(name, type, slug, replace) {
  const file = contentFile(name, type, slug);
  fs.writeFileSync(file, replace(fs.readFileSync(file, 'utf8')));
}
function failure(name, mutate, expected) {
  const output = makeCase(name, () => mutate(name));
  // A failed build must also remove stale artifacts, including older private data.
  fs.mkdirSync(output);
  fs.writeFileSync(path.join(output, 'stale.html'), 'STALE_CANARY');
  const result = fixtureBuild(name, {}, false);
  assert.notEqual(result.status, 0, name + ' must fail');
  assert.match(result.stdout + result.stderr, expected, name + ' must explain why: ' + result.stdout + result.stderr);
  assert.ok(!fs.existsSync(output), name + ' must remove all failed/stale output');
  pass(`${name} fails closed with useful error (${expected.source})`);
}

try {
  const production = path.join(ROOT, 'dist');
  const actualContent = snapshot(path.join(ROOT, 'content'));
  command('npm', ['run', 'build']);
  const prod = snapshot(production);
  const prodBytes = bytes(production);
  assert.ok(!prodBytes.includes('示例：'), 'Production must not select examples');
  assert.equal(Object.keys(prod).filter(name => name.endsWith('.html')).length, 4);
  for (const type of ['blog', 'notes', 'projects']) assert.match(read(production, `${type}/index.html`), /尚無已核准的公開內容/);
  const emptyRecent = recentSection(read(production, 'index.html'));
  assert.match(emptyRecent, /尚無已核准的公開內容/);
  assert.doesNotMatch(emptyRecent, /<(?:li|a|time)\b/);
  assert.ok(!read(production, 'rss.xml').includes('<item>'));
  verifyLinks(production);
  command('npm', ['run', 'build']);
  assert.deepEqual(snapshot(production), prod);
  pass('two clean production builds are byte-identical; example records stay unpublished and lists/feed are empty');

  command('npm', ['run', 'build:demo']);
  const demo = snapshot(production);
  let home = read(production, 'index.html');
  assert.ok(home.indexOf('href="/blog/example-workflow/"') < home.indexOf('href="/blog/example-reading/"'));
  assert.ok(home.includes('href="/blog/example-reading/"'));
  const demoRecent = recentSection(home);
  assert.deepEqual(hrefs(demoRecent), ['/blog/example-workflow/', '/notes/example-note/', '/blog/example-reading/']);
  const demoRows = [...demoRecent.matchAll(/<li>([\s\S]*?)<\/li>/g)].map(match => match[1]);
  for (const [i, [type, date]] of [
    ['Blog', '2026-11-01'], ['Notes', '2026-10-30T10:00:00+08:00'], ['Blog', '2026-10-28T09:00:00+08:00'],
  ].entries()) {
    assert.ok(demoRows[i].includes(`<span class="plain-list__meta">${type}</span>`));
    assert.ok(demoRows[i].includes(`datetime="${date}">${date.slice(0, 10)}（示例日期）</time>`));
  }
  for (const file of paths(production).filter(file => file.endsWith('.html'))) {
    const html = fs.readFileSync(file, 'utf8');
    assert.match(html, /DEMO／示例預覽/);
    assert.match(html, /\[DEMO 示例\]/);
  }
  assert.match(read(production, 'rss.xml'), /DEMO／示例/);
  assert.match(read(production, 'rss.xml'), /https:\/\/example\.invalid/);
  command('npm', ['run', 'build:demo']);
  assert.deepEqual(snapshot(production), demo);
  command('npm', ['run', 'build'], { DEMO_MODE: '1' });
  assert.deepEqual(snapshot(production), demo);
  previewSnapshot = demo;
  pass('explicit demo command and DEMO_MODE=1 agree; repeated clean demo builds are byte-identical and visibly labeled');

  const fixture = makeCase('approved');
  fixtureBuild('approved', { INERT_ENV_CANARY: 'ENVIRONMENT_SECRET_CANARY_c91f' });
  const approvedSnapshot = snapshot(fixture);
  const publicBytes = bytes(fixture);
  for (const canary of ['PRIVATE_BODY_CANARY_b42e', 'PRIVATE_METADATA_CANARY_b42e', 'DRAFT_BODY_CANARY_b42e', 'DRAFT_METADATA_CANARY_b42e', 'INTERNAL_METADATA_CANARY', 'ENVIRONMENT_SECRET_CANARY_c91f', '/notes/private-canary/', '/projects/draft-canary/', 'content/blog/', '.verification/']) {
    assert.ok(!publicBytes.includes(canary), 'Excluded data leaked into some output: ' + canary);
  }
  assert.equal(Object.keys(approvedSnapshot).filter(name => name.endsWith('.html')).length, 8);
  assert.ok(!fs.existsSync(path.join(fixture, 'notes/private-canary/index.html')));
  home = read(fixture, 'index.html');
  assert.ok(home.indexOf('href="/blog/fixture-newer/"') < home.indexOf('href="/blog/fixture-older/"'), 'Sort by instant including timezone');
  for (const [type, slug] of [['blog', 'fixture-older'], ['notes', 'fixture-note'], ['projects', 'fixture-project']]) {
    assert.match(read(fixture, `${type}/index.html`), new RegExp(`href="/${type}/${slug}/"`));
    assert.match(read(fixture, `${type}/${slug}/index.html`), new RegExp(`href="/${type}/">返回`));
  }
  const detail = read(fixture, 'blog/fixture-older/index.html');
  assert.ok(detail.includes('&lt;script&gt;globalThis.INERT_HTML_MARKER = 1&lt;/script&gt;'));
  assert.ok(!detail.includes('<script>globalThis.INERT_HTML_MARKER'));
  for (const literal of ['{{ 7 * 7 }}', '{% assign injected', '{{ injected }}', '{{ process.env }}', '{% include', '[[private-canary]]', '![[missing-code-only]]']) assert.ok(detail.includes(literal), 'Must remain inert literal: ' + literal);
  assert.ok(detail.includes('href="/notes/fixture-note/"'));
  assert.ok(detail.includes('href="/projects/fixture-project/"'));
  assert.match(read(fixture, 'rss.xml'), /&amp; &lt;safe&gt;/);
  verifyLinks(fixture);
  pass('isolated approved fixtures exercise list → Blog/Notes/Projects detail → back, timezone order, safe XML, inert HTML/template/code, and private/draft metadata/body exclusion in every output byte');

  const recentFixture = makeCase('recent-order');
  const noteDate = '2026-01-01T09:00:00+08:00';
  // Earlier calendar text, but a later instant than the Blog timestamp (08:30Z).
  const latestNote = '2025-12-31T23:30:00-10:00';
  edit('recent-order', 'notes', 'fixture-note', s => s.replaceAll(noteDate, latestNote)
    + '\n[Recent](/#recent) [Recent heading](/#recent-heading)\n');
  const noteTemplate = read(path.join(__dirname, 'fixtures/content'), 'notes/fixture-note.md');
  for (let i = 1; i <= 5; i++) {
    fs.writeFileSync(contentFile('recent-order', 'notes', `recent-${i}`), noteTemplate
      .replaceAll('fixture-note', `recent-${i}`).replaceAll(noteDate, `2025-12-${31 - i}`));
  }
  // Newer excluded candidates must neither appear nor consume the six places.
  for (const [type, slug] of [['notes', 'private-canary'], ['projects', 'fixture-project']]) {
    edit('recent-order', type, slug, s => s.replaceAll('2026-01-01', '2027-01-01'));
  }
  fs.writeFileSync(contentFile('recent-order', 'notes', 'recent-draft'),
    read(path.join(caseRoot('recent-order'), 'content'), 'notes/private-canary.md')
      .replaceAll('private-canary', 'recent-draft').replace('status: "approved"', 'status: "draft"')
      .replace('visibility: "private"', 'visibility: "public"'));
  fixtureBuild('recent-order');
  const recent = recentSection(read(recentFixture, 'index.html'));
  assert.deepEqual(hrefs(recent), [
    '/notes/fixture-note/', '/blog/fixture-newer/', '/blog/fixture-older/',
    '/notes/recent-1/', '/notes/recent-2/', '/notes/recent-3/',
  ], 'Recent must take six Blog/Notes entries in global published-at timestamp order');
  assert.ok(recent.includes(`datetime="${latestNote}">2025-12-31</time>`));
  assert.match(recent, /&amp; &lt;safe&gt;/);
  assert.doesNotMatch(recent, /示例日期|Projects|private-canary|draft-canary|recent-draft/);
  const recentBytes = bytes(recentFixture);
  for (const excluded of ['/notes/private-canary/', '/projects/draft-canary/', '/notes/recent-draft/', 'PRIVATE_BODY_CANARY_b42e', 'PRIVATE_METADATA_CANARY_b42e', 'DRAFT_BODY_CANARY_b42e', 'DRAFT_METADATA_CANARY_b42e']) {
    assert.ok(!recentBytes.includes(excluded), 'Recent fixture leaked excluded data: ' + excluded);
  }
  verifyLinks(recentFixture);
  pass('recent merges Blog/Notes by actual timestamp across types, caps at six, labels dates/types, allows its anchors, and excludes projects/private/draft entries');

  const templates = snapshot(path.join(ROOT, 'src'));
  const source = contentFile('approved', 'blog', 'fixture-older');
  const before = fs.readFileSync(source);
  try {
    fs.writeFileSync(source, before.toString().replace('BODY_ORIGINAL_MARKER', 'BODY_REPLACED_MARKER'));
    fixtureBuild('approved');
    assert.ok(read(fixture, 'blog/fixture-older/index.html').includes('BODY_REPLACED_MARKER'));
    assert.ok(!read(fixture, 'blog/fixture-older/index.html').includes('BODY_ORIGINAL_MARKER'));
    assert.deepEqual(snapshot(path.join(ROOT, 'src')), templates);
  } finally { fs.writeFileSync(source, before); }
  fixtureBuild('approved');
  assert.deepEqual(snapshot(fixture), approvedSnapshot);
  pass('replacing only Markdown updates the detail; restoring the fixture restores identical bytes with templates untouched');

  failure('duplicate-slug', name => edit(name, 'notes', 'private-canary', s => s.replace('slug: "private-canary"', 'slug: "fixture-older"')), /duplicate slug globally/);
  failure('duplicate-id', name => edit(name, 'notes', 'fixture-note', s => s.replace('id: "fixture-fixture-note"', 'id: "fixture-fixture-older"')), /duplicate id globally/);
  failure('missing-required', name => edit(name, 'blog', 'fixture-older', s => s.replace(/^summary:.*\n/m, '')), /missing required field summary/);
  failure('private-structure', name => edit(name, 'notes', 'private-canary', s => s.replace(/^title:.*\n/m, '')), /missing required field title/);
  failure('type-mismatch', name => edit(name, 'blog', 'fixture-older', s => s.replace('type: "blog"', 'type: "notes"')), /type does not match candidate directory/);
  failure('unsafe-slug', name => edit(name, 'blog', 'fixture-older', s => s.replace('slug: "fixture-older"', 'slug: "../escape"')), /slug must be a safe/);
  failure('unsafe-id', name => edit(name, 'blog', 'fixture-older', s => s.replace('id: "fixture-fixture-older"', 'id: "../escape"')), /id must be a safe/);
  failure('bad-tags', name => edit(name, 'blog', 'fixture-older', s => s.replace('tags: ["fixture"]', 'tags: "fixture"')), /tags must be a unique string array/);
  failure('date-impossible', name => edit(name, 'blog', 'fixture-older', s => s.replaceAll('"2026-01-01"', '"2026-02-30"')), /not a real valid ISO date/);
  failure('date-no-timezone', name => edit(name, 'blog', 'fixture-older', s => s.replaceAll('"2026-01-01"', '"2026-01-01T09:00:00"')), /timestamps require a timezone/);
  failure('date-time-overflow', name => edit(name, 'blog', 'fixture-older', s => s.replaceAll('"2026-01-01"', '"2026-01-01T25:00:00Z"')), /not a real valid ISO date/);
  failure('date-offset-overflow', name => edit(name, 'blog', 'fixture-older', s => s.replaceAll('"2026-01-01"', '"2026-01-01T09:00:00+14:30"')), /not a real valid ISO date/);
  failure('date-order', name => edit(name, 'blog', 'fixture-older', s => s.replace('updated_at: "2026-01-01"', 'updated_at: "2025-12-31"')), /updated_at cannot precede/);
  failure('private-wikilink', name => edit(name, 'blog', 'fixture-older', s => s + '\n[[private-canary]]\n'), /wikilink target unavailable/);
  failure('private-embed', name => edit(name, 'blog', 'fixture-older', s => s + '\n![[private-canary]]\n'), /wikilink embed target unavailable/);
  failure('draft-wikilink', name => edit(name, 'blog', 'fixture-older', s => s + '\n[[draft-canary]]\n'), /wikilink target unavailable/);
  failure('missing-wikilink', name => edit(name, 'blog', 'fixture-older', s => s + '\n[[missing-target]]\n'), /wikilink target unavailable/);
  failure('private-markdown-link', name => edit(name, 'blog', 'fixture-older', s => s + '\n[private](/notes/private-canary/)\n'), /selected public route/);
  failure('missing-anchor', name => edit(name, 'blog', 'fixture-older', s => s + '\n[missing](#does-not-exist)\n'), /unresolved public anchor fragment/);
  for (const [name, url] of [['javascript', 'javascript:alert(1)'], ['encoded-javascript', 'javascript%3Aalert%281%29'], ['data', 'data:text/html;base64,eA=='], ['file', 'file:///private/secret.md'], ['obsidian', 'obsidian://open?path=secret'], ['network-relative', '//localhost/secret'], ['private-http', 'https://127.0.0.1/secret'], ['local-path', '/Users/example/secret.md']]) {
    failure('url-' + name, fixtureName => edit(fixtureName, 'blog', 'fixture-older', s => s + `\n[unsafe](${url})\n`), /unsafe Markdown URL|public HTTP\(S\)|public hostname|selected public route/);
  }
  failure('private-image', name => edit(name, 'blog', 'fixture-older', s => s + '\n![secret](file:///private/secret.png)\n'), /public hostname|public HTTP\(S\)/);
  failure('private-source-url', name => edit(name, 'blog', 'fixture-older', s => s.replace('status: "approved"', 'source_url: "https://notes.internal/secret"\nstatus: "approved"')), /public hostname/);
  failure('javascript-frontmatter', name => edit(name, 'blog', 'fixture-older', () => '---javascript\n({title: require("node:fs").writeFileSync(".verification/EXECUTED", "bad")})\n---\nBODY\n'), /bare --- YAML frontmatter/);
  failure('ambiguous-frontmatter', name => edit(name, 'blog', 'fixture-older', s => s.replace('layout: INTERNAL_METADATA_CANARY', '---not-a-fence\nlayout: INTERNAL_METADATA_CANARY')), /unambiguous bare --- YAML frontmatter/);
  assert.ok(!fs.existsSync(path.join(SCRATCH, 'EXECUTED')));
  failure('yaml-executable-tag', name => edit(name, 'blog', 'fixture-older', s => s.replace('title: "TEST FIXTURE ONLY: fixture-older & <safe>"', 'title: !!js/function "function() { return 1; }"')), /invalid YAML/);
  failure('yaml-duplicate-key', name => edit(name, 'blog', 'fixture-older', s => s.replace('status: "approved"', 'status: "approved"\nstatus: "demo"')), /invalid YAML/);
  failure('candidate-symlink', name => fs.symlinkSync('fixture-older.md', contentFile(name, 'blog', 'linked')), /symlinks are forbidden/);

  const modeOutput = makeCase('mode-target');
  const modeTarget = read(path.join(__dirname, 'fixtures/content'), 'notes/fixture-note.md')
    .replaceAll('fixture-note', 'fixture-demo').replace('status: "approved"', 'status: "demo"').replace('[[fixture-older]]', 'DEMO fixture body.');
  fs.writeFileSync(contentFile('mode-target', 'notes', 'fixture-demo'), modeTarget);
  edit('mode-target', 'blog', 'fixture-older', s => s + '\n[[fixture-demo]]\n');
  const absent = fixtureBuild('mode-target', {}, false);
  assert.notEqual(absent.status, 0); assert.match(absent.stdout + absent.stderr, /wikilink target unavailable/);
  assert.ok(!fs.existsSync(modeOutput));
  fixtureBuild('mode-target', { DEMO_MODE: '1', SITE_URL: 'https://preview.example.invalid' });
  assert.ok(read(modeOutput, 'rss.xml').includes('https://preview.example.invalid/notes/fixture-demo/'));
  assert.ok(!bytes(modeOutput).includes('PRIVATE_BODY_CANARY_b42e'));
  assert.ok(!bytes(modeOutput).includes('INTERNAL_METADATA_CANARY'));
  pass('wikilinks resolve only current-mode targets; demo still excludes private/draft candidates; SITE_URL configures absolute feed/sitemap URLs');

  const denied = command(process.execPath, ['scripts/build.js'], { BUILDER_FIXTURE: '../content' }, false);
  assert.notEqual(denied.status, 0); assert.match(denied.stderr, /requires VERIFICATION_MODE=1/);
  makeCase('unmarked');
  fs.unlinkSync(path.join(caseRoot('unmarked'), '.fixture'));
  const unmarked = fixtureBuild('unmarked', {}, false);
  assert.notEqual(unmarked.status, 0); assert.match(unmarked.stderr, /Missing isolated test fixture marker/);
  assert.deepEqual(snapshot(production), demo, 'Fixture builds must never touch normal dist');
  assert.deepEqual(snapshot(path.join(ROOT, 'content')), actualContent, 'Never approve or modify real examples');
  assert.deepEqual(snapshot(path.join(ROOT, 'src')), templates);
  verifyLinks(production, true);
  pass('fixture override is gated, marked, local and output-isolated; all original example content stays unchanged; final dist is demo preview');
  console.log(`PASS ${checks} behavior groups; no network or browser used. Contrast report: tests/contrast-results.txt`);
} catch (error) {
  console.error(error.stack || error.message);
  process.exitCode = 1;
}
