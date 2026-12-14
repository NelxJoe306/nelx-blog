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
    const winNpm = process.platform === 'win32' && executable === 'npm';
    result = spawnSync(winNpm ? 'npm.cmd' : executable, args, { cwd: ROOT, env: { ...baseEnv, ...env }, stdio: ['ignore', stdout, stderr], shell: winNpm });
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
  return Object.fromEntries(paths(base).map(file => [path.relative(base, file).split(path.sep).join('/'), crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')]));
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
function zhDate(iso) {
  const [year, month, day] = String(iso).slice(0, 10).split('-').map(Number);
  return `${year}年${month}月${day}日`;
}
function undecorated(base) {
  for (const file of paths(base).filter(file => file.endsWith('.html'))) {
    assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /class="(?:stamp|marker|marker__text|marker__stroke|wavy-rule)"/, 'Production/approved details must omit demo decorations: ' + file);
  }
}
function pythonCommand() {
  if (process.env.PYTHON) return process.env.PYTHON;
  for (const candidate of ['python3', 'python']) {
    const probe = spawnSync(candidate, ['--version'], { stdio: 'ignore' });
    if (!probe.error && probe.status === 0) return candidate;
  }
  return 'python3';
}
const PYTHON = pythonCommand();

function verifyLinks(base, report = false) {
  for (const file of paths(base).filter(file => file.endsWith('.html'))) {
    const html = fs.readFileSync(file, 'utf8');
    const brand = /<a class="nav__brand" href="([^"]+)">([\s\S]*?)<\/a>/.exec(html);
    assert.ok(brand, `${file}: Missing nav brand link`);
    assert.equal(brand[1], path.relative(base, file) === 'index.html' ? '#top' : '/', `${file}: Logo must link to the top on home and to home elsewhere`);
    assert.doesNotMatch(brand[0], /github|avatars\.githubusercontent\.com/i, `${file}: Brand must not link to or hotlink GitHub`);
    assert.match(brand[2], /<img class="nav__avatar"[^>]*src="\/assets\/avatar\.jpg"/, `${file}: Brand must include the local nav avatar`);
    assert.match(brand[2], />Nelx$/, `${file}: Brand text must remain Nelx`);
  }
  const result = command(PYTHON, ['tests/design-check.py', path.relative(ROOT, base), ...(report ? ['--report'] : [])]);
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
  for (const demoMarker of ['DEMO／示例预览', '示例日期', '示例：静态阅读', '示例：公开写作', '示例：从笔记到发布', '示例：个人项目']) {
    assert.ok(!prodBytes.includes(demoMarker), 'Production must not select examples: ' + demoMarker);
  }
  undecorated(production);
  assert.equal(Object.keys(prod).filter(name => name.endsWith('.html')).length, 31);
  const productionPages = [
    'blog/ai-critical-thinking/index.html',
    'blog/agent-trajectory-data/index.html',
    'blog/fragmented-learning/index.html',
    'blog/testdev-aspects/index.html',
    'notes/workflow-for-ai-coding/index.html',
    'notes/agent-tools-and-verification/index.html',
    'notes/wwdc26-design-principles/index.html',
    'notes/tau-agent-architecture/index.html',
    'notes/tau-agent-loop/index.html',
    'notes/tau-agent-session/index.html',
    'notes/tau-agent-network/index.html',
    'notes/tau-agent-tools/index.html',
    'notes/tau-agent-safeguards/index.html',
    'notes/obsidian-self-study-vault/index.html',
    'notes/mysql-brocode-full-course/index.html',
    'notes/java-6092-index/index.html',
    'notes/java-6092-basics/index.html',
    'notes/java-6092-loops-arrays-classes/index.html',
    'notes/cs61a-index/index.html',
    'notes/cs61a-recursion/index.html',
    'notes/cs61a-sequences-abstraction-trees/index.html',
    'notes/cs61a-mutability-iterators-objects/index.html',
    'notes/cs61a-inheritance-representation/index.html',
    'notes/cs61a-linked-lists-efficiency/index.html',
    'notes/cs61a-scheme/index.html',
  ];
  for (const page of productionPages) assert.ok(prod[page], 'Production must include ' + page);
  for (const unpublished of ['blog/example-workflow/index.html', 'blog/example-reading/index.html', 'notes/example-note/index.html', 'projects/example-project/index.html']) {
    assert.ok(!prod[unpublished], 'Demo examples must stay out of production: ' + unpublished);
  }
  assert.match(read(production, 'blog/index.html'), /href="\/blog\/ai-critical-thinking\/"/);
  assert.match(read(production, 'blog/index.html'), /href="\/blog\/agent-trajectory-data\/"/);
  assert.match(read(production, 'blog/index.html'), /href="\/blog\/fragmented-learning\/"/);
  assert.doesNotMatch(read(production, 'blog/index.html'), /尚无已核准的公开内容|example-workflow|example-reading/);
  assert.match(read(production, 'notes/index.html'), /href="\/notes\/workflow-for-ai-coding\/"/);
  assert.match(read(production, 'notes/index.html'), /href="\/notes\/tau-agent-architecture\/"/);
  assert.doesNotMatch(read(production, 'notes/index.html'), /尚无已核准的公开内容|example-note/);
  assert.match(read(production, 'projects/index.html'), /尚无已核准的公开内容/);
  const productionRecent = recentSection(read(production, 'index.html'));
  assert.deepEqual(hrefs(productionRecent), [
    '/blog/agent-trajectory-data/',
    '/blog/fragmented-learning/',
    '/blog/testdev-aspects/',
    '/blog/ai-critical-thinking/',
    '/notes/agent-tools-and-verification/',
    '/notes/wwdc26-design-principles/',
  ]);
  assert.doesNotMatch(productionRecent, /尚无已核准的公开内容|示例日期|example-/);
  const productionRss = read(production, 'rss.xml');
  assert.match(productionRss, /<item>/);
  for (const slug of [
    '/blog/ai-critical-thinking/', '/blog/agent-trajectory-data/', '/blog/fragmented-learning/', '/blog/testdev-aspects/',
    '/notes/workflow-for-ai-coding/', '/notes/agent-tools-and-verification/', '/notes/wwdc26-design-principles/',
    '/notes/tau-agent-architecture/', '/notes/tau-agent-loop/', '/notes/tau-agent-session/',
    '/notes/tau-agent-network/', '/notes/tau-agent-tools/', '/notes/tau-agent-safeguards/',
    '/notes/obsidian-self-study-vault/', '/notes/mysql-brocode-full-course/',
    '/notes/java-6092-index/', '/notes/java-6092-basics/', '/notes/java-6092-loops-arrays-classes/',
    '/notes/cs61a-index/', '/notes/cs61a-recursion/', '/notes/cs61a-sequences-abstraction-trees/',
    '/notes/cs61a-mutability-iterators-objects/', '/notes/cs61a-inheritance-representation/',
    '/notes/cs61a-linked-lists-efficiency/', '/notes/cs61a-scheme/',
  ]) assert.match(productionRss, new RegExp(slug.replaceAll('/', '\\/')));
  assert.doesNotMatch(productionRss, /example-workflow|example-reading|example-note|example-project|示例：/);
  assert.ok(read(production, 'blog/ai-critical-thinking/index.html').includes('<p class="article-sources">来源：<a href="https://x.com/addyosmani/status/2117512471930167377" target="_blank" rel="noopener noreferrer">Addy Osmani 原帖</a></p>'));
  assert.ok(read(production, 'notes/workflow-for-ai-coding/index.html').includes('<p class="article-sources">来源：<a href="https://www.youtube.com/watch?v=-QFHIoCo-Ko" target="_blank" rel="noopener noreferrer">Matt Pocock 工作坊录像 (YouTube)</a>、<a href="https://ai.engineer/talks/-QFHIoCo-Ko-ai-coding-workflow" target="_blank" rel="noopener noreferrer">AI Engineer 官方页面</a>、<a href="https://www.aihero.dev/skills-setup-matt-pocock-skills" target="_blank" rel="noopener noreferrer">Matt Pocock《The /setup-matt-pocock-skills Skill》(AI Hero)</a>、<a href="https://github.com/mattpocock/skills" target="_blank" rel="noopener noreferrer">mattpocock/skills (GitHub)</a></p>'));
  verifyLinks(production);
  command('npm', ['run', 'build']);
  assert.deepEqual(snapshot(production), prod);
  pass('two clean production builds are byte-identical; approved articles appear in lists, details, recent and RSS with sources; demo examples stay unpublished and Projects remains empty');

  command('npm', ['run', 'build:demo']);
  const demo = snapshot(production);
  let home = read(production, 'index.html');
  assert.ok(home.indexOf('href="/blog/testdev-aspects/"') < home.indexOf('href="/blog/ai-critical-thinking/"'));
  const demoRecent = recentSection(home);
  assert.deepEqual(hrefs(demoRecent), [
    '/blog/agent-trajectory-data/',
    '/blog/fragmented-learning/',
    '/blog/testdev-aspects/',
    '/blog/ai-critical-thinking/',
    '/blog/example-workflow/',
    '/notes/example-note/',
  ]);
  const demoRows = [...demoRecent.matchAll(/<li>([\s\S]*?)<\/li>/g)].map(match => match[1]);
  for (const [i, [date, example]] of [
    ['2026-11-15', false],
    ['2026-11-15', false],
    ['2026-11-11', false],
    ['2026-11-04', false],
    ['2026-11-01', true],
    ['2026-10-30T10:00:00+08:00', true],
  ].entries()) {
    assert.ok(demoRows[i].includes('class="list-row"') || demoRows[i].includes('class="list-row '));
    assert.doesNotMatch(demoRows[i], /plain-list__meta|阅读文章|link-arrow/);
    assert.ok(demoRows[i].includes(`datetime="${date}">${zhDate(date)}${example ? '（示例日期）' : ''}</time>`));
    assert.ok(demoRows[i].includes('list-row__arrow'));
  }
  for (const file of paths(production).filter(file => file.endsWith('.html'))) {
    const html = fs.readFileSync(file, 'utf8');
    assert.match(html, /DEMO／示例预览/);
    assert.match(html, /\[DEMO 示例\]/);
  }
  assert.match(read(production, 'rss.xml'), /DEMO／示例/);
  assert.match(read(production, 'rss.xml'), /https:\/\/example\.invalid/);
  const demoSources = read(production, 'blog/example-reading/index.html');
  assert.match(demoSources, /<h1 id="content-title">示例：<span class="marker"><span class="marker__text">静态阅读<\/span>/);
  assert.match(demoSources, /<span class="stamp" title="示例标记" aria-hidden="true">新<\/span>/);
  assert.match(demoSources, /<\/blockquote>\s*<svg class="wavy-rule"[\s\S]*?<\/svg>\s*<h3 id="heading-2">示例代码<\/h3>/);
  assert.ok(demoSources.includes('<ul class="tag-list" aria-label="文章标签"><li><span class="tag">示例</span></li><li><span class="tag">阅读</span></li></ul>'));
  assert.match(demoSources, /<p class="article-meta"><time[^\n]*<\/time>(?: · 约 \d+ 分钟（[\d,]+ 字）)?<\/p>/);
  assert.doesNotMatch(/<p class="article-meta">([^\n]*)<\/p>/.exec(demoSources)[1], / \/ |class="tag"/);
  for (const file of paths(production).filter(file => file.endsWith('.html'))) {
    const html = fs.readFileSync(file, 'utf8');
    const example = /<p class="article-meta">[^\n]*示例日期/.test(html);
    assert.equal((html.match(/class="stamp"/g) || []).length, Number(example), 'Only demo example details get a stamp: ' + file);
    if (file !== path.join(production, 'blog/example-reading/index.html')) assert.doesNotMatch(html, /class="(?:marker|marker__stroke|wavy-rule)"/);
  }
  assert.ok(demoSources.includes('<p class="article-sources">来源：<a href="https://example.com/reference-one" target="_blank" rel="noopener noreferrer">示例参考一</a>、<a href="https://example.com/reference-two" target="_blank" rel="noopener noreferrer">示例参考二</a></p>'));
  assert.doesNotMatch(read(production, 'blog/example-workflow/index.html'), /class="article-sources"|来源：/);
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
  undecorated(fixture);
  for (const canary of ['PRIVATE_BODY_CANARY_b42e', 'PRIVATE_METADATA_CANARY_b42e', 'DRAFT_BODY_CANARY_b42e', 'DRAFT_METADATA_CANARY_b42e', 'INTERNAL_METADATA_CANARY', 'ENVIRONMENT_SECRET_CANARY_c91f', '/notes/private-canary/', '/projects/draft-canary/', 'content/blog/', '.verification/']) {
    assert.ok(!publicBytes.includes(canary), 'Excluded data leaked into some output: ' + canary);
  }
  assert.equal(Object.keys(approvedSnapshot).filter(name => name.endsWith('.html')).length, 10);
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

  const decorationGate = makeCase('demo-decoration-gate');
  const approvedReading = read(path.join(__dirname, 'fixtures/content'), 'blog/fixture-older.md')
    .replace('id: "fixture-fixture-older"', 'id: "demo-blog-reading"')
    .replace('slug: "fixture-older"', 'slug: "example-reading"')
    .replace(/^title:.*$/m, 'title: "示例：静态阅读页"')
    .replace(/\r?\n---\r?\n[\s\S]*$/, '\n---\n> 正式引文\n\n## 正式标题\n');
  fs.writeFileSync(contentFile('demo-decoration-gate', 'blog', 'example-reading'), approvedReading);
  fixtureBuild('demo-decoration-gate');
  undecorated(decorationGate);
  fixtureBuild('demo-decoration-gate', { DEMO_MODE: '1' });
  undecorated(decorationGate);
  pass('the reading demo id/slug/title alone cannot decorate approved articles in either production or mixed demo builds');

  const sourcesFixture = makeCase('sources');
  const sources = [
    { title: '<b>First & "quoted" \'source\'</b>', url: 'https://www.wikipedia.org/wiki/Reference_one?value="<one>"&quote=\'yes\'#part' },
    { title: 'Second source', url: 'http://www.wikipedia.org/wiki/Reference_two?b=2&a=1' },
  ];
  edit('sources', 'blog', 'fixture-older', s => s.replace(/\r?\n---\r?\n/, `\nsource_url: "https://www.wikipedia.org/wiki/Demo?x=1&y=2"\nsources: ${JSON.stringify(sources)}\n---\n`));
  edit('sources', 'blog', 'fixture-older', s => s.replace('tags: ["fixture"]', 'tags: ["<b>tag</b>", "&tag"]'));
  edit('sources', 'notes', 'fixture-note', s => s.replace(/\r?\n---\r?\n/, '\nsources: []\n---\n'));
  fixtureBuild('sources');
  const sourcesDetail = read(sourcesFixture, 'blog/fixture-older/index.html');
  const sourcesLine = '<p class="article-sources">来源：<a href="https://www.wikipedia.org/wiki/Reference_one?value=&quot;&lt;one&gt;&quot;&amp;quote=&#39;yes&#39;#part" target="_blank" rel="noopener noreferrer">&lt;b&gt;First &amp; &quot;quoted&quot; &#39;source&#39;&lt;/b&gt;</a>、<a href="http://www.wikipedia.org/wiki/Reference_two?b=2&amp;a=1" target="_blank" rel="noopener noreferrer">Second source</a></p>';
  assert.ok(sourcesDetail.includes(sourcesLine), 'Sources must escape titles/URLs, preserve order, use 、 and set target/rel on every link');
  assert.equal(sourcesDetail.match(/class="article-sources"/g)?.length, 1);
  assert.match(sourcesDetail, /<p class="article-meta">[^\n]*<\/p>\s*<p class="article-sources">[^\n]*<\/p>\s*<ul class="tag-list" aria-label="文章标签">[^\n]*<\/ul>\s*<\/header>\s*(?:<details class="article-toc[^"]*"[\s\S]*?<\/details>\s*)?<div class="article-body">/);
  assert.ok(sourcesDetail.includes('<li><span class="tag">&lt;b&gt;tag&lt;/b&gt;</span></li><li><span class="tag">&amp;tag</span></li>'), 'Header tag capsules must escape content');
  assert.ok(sourcesDetail.includes('<p class="article-source"><a href="https://www.wikipedia.org/wiki/Demo?x=1&amp;y=2" rel="noopener noreferrer">公开来源</a></p>'), 'source_url must retain its existing markup and behavior alongside sources');
  for (const route of ['blog/fixture-newer/index.html', 'notes/fixture-note/index.html', 'index.html', 'blog/index.html']) {
    assert.doesNotMatch(read(sourcesFixture, route), /class="article-sources"|来源：/, 'Absent/empty sources and listings must omit the line: ' + route);
  }
  verifyLinks(sourcesFixture);
  pass('sources render once directly below article-meta with ordered escaped HTTP(S) links; absent/empty sources omit the line and source_url stays unchanged');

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
  assert.ok(recent.includes(`datetime="${latestNote}">2025年12月31日</time>`));
  assert.match(recent, /&amp; &lt;safe&gt;/);
  assert.doesNotMatch(recent, /示例日期|Projects|private-canary|draft-canary|recent-draft/);
  const recentBytes = bytes(recentFixture);
  for (const excluded of ['/notes/private-canary/', '/projects/draft-canary/', '/notes/recent-draft/', 'PRIVATE_BODY_CANARY_b42e', 'PRIVATE_METADATA_CANARY_b42e', 'DRAFT_BODY_CANARY_b42e', 'DRAFT_METADATA_CANARY_b42e']) {
    assert.ok(!recentBytes.includes(excluded), 'Recent fixture leaked excluded data: ' + excluded);
  }
  verifyLinks(recentFixture);
  pass('recent merges Blog/Notes by actual timestamp across types, caps at six, uses compact date/title rows, allows its anchors, and excludes projects/private/draft entries');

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
  failure('missing-required', name => edit(name, 'blog', 'fixture-older', s => s.replace(/^summary:.*\r?\n/m, '')), /missing required field summary/);
  failure('private-structure', name => edit(name, 'notes', 'private-canary', s => s.replace(/^title:.*\r?\n/m, '')), /missing required field title/);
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
  for (const [label, value] of [
    ['null', null], ['string', 'source'], ['object', { title: 'Source', url: 'https://example.com/' }], ['number', 1], ['boolean', true],
    ['null-item', [null]], ['string-item', ['source']], ['array-item', [[]]], ['number-item', [1]],
    ['missing-title', [{ url: 'https://example.com/' }]], ['empty-title', [{ title: '', url: 'https://example.com/' }]],
    ['blank-title', [{ title: ' \t ', url: 'https://example.com/' }]], ['number-title', [{ title: 1, url: 'https://example.com/' }]],
    ['missing-url', [{ title: 'Source' }]],
    ...[
      ['javascript', 'javascript:alert(1)'], ['ftp', 'ftp://example.com/file'], ['data', 'data:text/html,bad'],
      ['relative', '/reference'], ['network-relative', '//example.com/reference'], ['malformed', 'https://'],
      ['empty-url', ''], ['null-url', null], ['number-url', 1], ['space-url', 'https://example.com/with space'],
      ['backslash-url', 'https://example.com/\\path'],
      ['localhost-url', 'http://localhost/secret'], ['loopback-url', 'https://127.0.0.1/secret'],
      ['internal-url', 'https://notes.internal/secret'],
    ].map(([label, url]) => [label, [{ title: 'Source', url }]]),
    ['later-item', [{ title: 'Valid', url: 'https://www.wikipedia.org/' }, { title: 'Invalid', url: 'ftp://example.com/' }]],
  ]) {
    failure('sources-' + label, name => edit(name, 'blog', 'fixture-older', s => s.replace(/\r?\n---\r?\n/, `\nsources: ${JSON.stringify(value)}\n---\n`)),
      /content[\\/]blog[\\/]fixture-older\.md sources(?:\[\d+\](?:\.url)?)?: (?:must be|title must be|URL must be|URL must use)/);
  }
  failure('private-sources', name => edit(name, 'notes', 'private-canary', s => s.replace(/\r?\n---\r?\n/, '\nsources: [{title: Source, url: "javascript:alert(1)"}]\n---\n')),
    /content[\\/]notes[\\/]private-canary\.md sources\[0\]\.url: URL must be/);
  failure('javascript-frontmatter', name => edit(name, 'blog', 'fixture-older', () => '---javascript\n({title: require("node:fs").writeFileSync(".verification/EXECUTED", "bad")})\n---\nBODY\n'), /bare --- YAML frontmatter/);
  failure('ambiguous-frontmatter', name => edit(name, 'blog', 'fixture-older', s => s.replace('layout: INTERNAL_METADATA_CANARY', '---not-a-fence\nlayout: INTERNAL_METADATA_CANARY')), /unambiguous bare --- YAML frontmatter/);
  assert.ok(!fs.existsSync(path.join(SCRATCH, 'EXECUTED')));
  failure('yaml-executable-tag', name => edit(name, 'blog', 'fixture-older', s => s.replace('title: "TEST FIXTURE ONLY: fixture-older & <safe>"', 'title: !!js/function "function() { return 1; }"')), /invalid YAML/);
  failure('yaml-duplicate-key', name => edit(name, 'blog', 'fixture-older', s => s.replace('status: "approved"', 'status: "approved"\nstatus: "demo"')), /invalid YAML/);
  try {
    failure('candidate-symlink', name => fs.symlinkSync('fixture-older.md', contentFile(name, 'blog', 'linked')), /symlinks are forbidden/);
  } catch (err) {
    if (process.platform === 'win32' && err && err.code === 'EPERM') {
      console.log('SKIP candidate-symlink (Windows symlink privilege required)');
    } else {
      throw err;
    }
  }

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
