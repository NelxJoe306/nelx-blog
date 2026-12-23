'use strict';

// Node-only output and runtime contract checks. No browser, HTTP server or network.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
const { pathToFileURL, fileURLToPath } = require('node:url');
const { spawnSync } = require('node:child_process');
const offline = require('../lib/offline');
const ROOT = path.resolve(__dirname, '..');
const SCRATCH = path.join(ROOT, '.verification');
const HTTP = path.join(ROOT, 'dist'), OUTPUT = path.join(ROOT, 'offline-dist');
const env = { ...process.env };
for (const key of ['DEMO_MODE', 'BUILDER_FIXTURE', 'VERIFICATION_MODE', 'SITE_URL']) delete env[key];
let groups = 0, references = 0, runtimeCases = 0;
function pass(message) { groups++; console.log('PASS ' + message); }
function files(base) {
  return fs.readdirSync(base, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap(item => {
    assert.ok(!item.isSymbolicLink(), 'No output symlinks');
    return item.isDirectory() ? files(path.join(base, item.name)) : [path.join(base, item.name)];
  });
}
function snapshot(base) {
  return Object.fromEntries(files(base).map(file => [path.relative(base, file), crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')]));
}
function read(base, file) { return fs.readFileSync(path.join(base, file), 'utf8'); }
function command(args, extra = {}, success = true) {
  fs.mkdirSync(SCRATCH, { recursive: true });
  assert.ok(!fs.lstatSync(SCRATCH).isSymbolicLink());
  const out = path.join(SCRATCH, '.offline-stdout'), err = path.join(SCRATCH, '.offline-stderr');
  const stdout = fs.openSync(out, 'w'), stderr = fs.openSync(err, 'w');
  let result;
  try { result = spawnSync(process.execPath, ['scripts/build.js', ...args], { cwd: ROOT, env: { ...env, ...extra }, stdio: ['ignore', stdout, stderr] }); }
  finally { fs.closeSync(stdout); fs.closeSync(stderr); }
  if (result.error) throw result.error;
  result.message = fs.readFileSync(out, 'utf8') + fs.readFileSync(err, 'utf8');
  if (success) assert.equal(result.status, 0, result.message);
  return result;
}
const unescape = value => value.replace(/&(?:amp|quot|apos|lt|gt|#\d+|#x[0-9a-f]+);/gi, entity => {
  const name = entity.slice(1, -1).toLowerCase();
  return name[0] === '#' ? String.fromCodePoint(name[1] === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1)))
    : { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' }[name];
});
function attributes(tag) {
  return Object.fromEntries([...tag.matchAll(/\s([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(m => [m[1].toLowerCase(), unescape(m[2] ?? m[3])]));
}
function tags(html) {
  // Raw script text (including selectors and JSON) is not HTML attributes.
  const markup = html.replace(/<!--[\s\S]*?-->/g, '').replace(/(<script\b[^>]*>)[\s\S]*?(<\/script\s*>)/gi, '$1$2');
  return [...markup.matchAll(/<([a-z][\w-]*)\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi)].map(m => ({ name: m[1].toLowerCase(), attrs: attributes(m[0]) }));
}
function scripts(html) {
  return [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)].map(m => ({ attrs: attributes('<script ' + m[1] + '>'), code: m[2] }));
}
function scene(html) {
  const data = scripts(html).filter(s => s.attrs.id === 'scene-data');
  assert.equal(data.length, 1);
  assert.equal(data[0].attrs.type, 'application/json');
  return JSON.parse(data[0].code);
}
function executable(html) { return scripts(html).filter(s => s.attrs.type !== 'application/json').map(s => s.code); }
function resolve(base, from, ref, resource = false) {
  references++;
  assert.doesNotMatch(ref, /^[\/\\]|[\s\u0000-\u001f\u007f\\]/, `${from}: ${ref}`);
  if (/^https?:\/\//i.test(ref)) { assert.ok(!resource, 'No remote runtime resources'); return; }
  const url = new URL(ref, pathToFileURL(path.join(base, from)));
  assert.equal(url.protocol, 'file:', 'Only local files or optional HTTP(S) navigation');
  const target = fileURLToPath(url);
  assert.ok(target.startsWith(base + path.sep), 'References stay inside the output');
  assert.ok(fs.existsSync(target) && fs.statSync(target).isFile(), `${from} → ${ref} must be an explicit existing file`);
  if (url.hash && target.endsWith('.html')) {
    const ids = new Set(tags(fs.readFileSync(target, 'utf8')).map(t => t.attrs.id).filter(Boolean));
    assert.ok(ids.has(decodeURIComponent(url.hash.slice(1))), `${from} → ${ref} anchor must exist`);
  }
  return target;
}
function cssReferences(source) {
  const clean = source.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(clean, /@import\b/i);
  return [...clean.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^\s)]*))\s*\)/gi)].map(m => m[1] ?? m[2] ?? m[3]);
}
function verifyOutput(base, fixture = false) {
  const all = files(base);
  for (const file of all) {
    const name = path.relative(base, file).split(path.sep).join('/');
    assert.match(name, /^(?:index\.html|(?:about|blog|notes|thoughts|projects|lab|friends)\/(?:[a-z0-9-]+\/)?index\.html|(?:styles|body)\.css|(?:rss|sitemap)\.xml|assets\/(?:[^/]+\/)*[^/]+)$/);
    if (name.endsWith('.css')) for (const ref of cssReferences(read(base, name))) resolve(base, name, ref, true);
    if (!name.endsWith('.html')) continue;
    const html = read(base, name);
    const markup = tags(html);
    const countClass = value => markup.filter(tag => (tag.attrs.class || '').split(/\s+/).includes(value)).length;
    const example = /<p class="article-meta">[^\n]*示例日期/.test(html);
    const readingDemo = !fixture && name === 'blog/example-reading/index.html';
    assert.equal(countClass('stamp'), Number(example), 'Only example details get a demo stamp: ' + name);
    assert.equal(countClass('marker'), Number(readingDemo), 'Marker is limited to the reading demo: ' + name);
    assert.equal(countClass('wavy-rule'), Number(readingDemo), 'Wave is limited to the reading demo: ' + name);
    if (countClass('article-body')) {
      assert.equal(countClass('tag-list'), 1);
      assert.ok(countClass('tag') > 0);
      assert.doesNotMatch(/<p class="article-meta">([^\n]*)<\/p>/.exec(html)[1], / \/ |class="tag"/);
    } else assert.equal(countClass('tag'), 0, 'Tag capsules belong only in detail headers');
    const brandHref = tags(html).find(tag => tag.name === 'a' && tag.attrs.class === 'nav__brand')?.attrs.href;
    assert.equal(name === 'index.html' ? brandHref : resolve(base, name, brandHref),
      name === 'index.html' ? '#top' : path.join(base, 'index.html'), `${name}: Logo must link to the top on home and to the existing root index.html elsewhere`);
    assert.match(html, /DEMO／示例预览/);
    assert.match(html, /\[DEMO 示例\]/);
    for (const tag of tags(html)) {
      assert.notEqual(tag.name, 'base');
      assert.ok(!('srcset' in tag.attrs));
      for (const key of ['href', 'src', 'poster']) {
        if (key in tag.attrs) resolve(base, name, tag.attrs[key], key !== 'href' ||
          !(tag.name === 'a' || (tag.name === 'link' && tag.attrs.rel === 'alternate')));
      }
      if (tag.attrs.style) for (const ref of cssReferences(tag.attrs.style)) resolve(base, name, ref, true);
    }
    for (const script of executable(html)) {
      new vm.Script(script, { filename: name });
      assert.doesNotMatch(script, /\b(?:fetch\s*\(|XMLHttpRequest\b|importScripts\s*\(|WebSocket\b|EventSource\b)/);
    }
    const config = scene(html);
    assert.equal(config.layers.length, 4);
    for (const layer of config.layers) resolve(base, name, layer.file, true);
  }
  const excluded = ['PRIVATE_BODY_CANARY_b42e', 'PRIVATE_METADATA_CANARY_b42e', 'DRAFT_BODY_CANARY_b42e', 'DRAFT_METADATA_CANARY_b42e',
    'INTERNAL_METADATA_CANARY', 'OFFLINE_REVIEW_CANARY', 'OFFLINE_REJECTED_CANARY', 'OFFLINE_PRIVATE_DEMO_CANARY',
    'ENVIRONMENT_SECRET_CANARY_OFFLINE', 'STALE_PRIVATE_CANARY_OFFLINE', '/notes/private-canary/', '/projects/draft-canary/',
    'source_path', 'review_fields', 'date_source', '.verification/', 'content/blog/', ...(!fixture ? ['TEST FIXTURE ONLY'] : [])];
  for (const file of all) for (const canary of excluded) assert.ok(!fs.readFileSync(file).includes(Buffer.from(canary)), `${file} leaks ${canary}`);
  assert.match(read(base, 'sitemap.xml'), /DEMO 示例预览/);
  return all.filter(file => file.endsWith('.html')).length;
}

// A small DOM stub exercises the actual emitted scripts. It models contracts,
// not rendering, layout, event dispatch by a browser, or browser file policies.
class Element {
  constructor() {
    this.attrs = {}; this.events = {}; this.children = []; this.style = {}; this.dataset = {};
    this.rect = { top: 500, left: 0, width: 1440 }; this.classes = new Set();
    this.classList = { add: c => this.classes.add(c), remove: c => this.classes.delete(c), contains: c => this.classes.has(c) };
  }
  setAttribute(k, v) { this.attrs[k] = v; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(k, cb) { (this.events[k] ??= []).push(cb); }
  emit(k, event = {}) { for (const cb of this.events[k] || []) cb(event); }
  append(node) { this.children.push(node); }
  contains(node) { return this === node || this.children.some(child => child.contains(node)); }
  getBoundingClientRect() { return this.rect; }
}
function runtime(base, name, preference, behavior = false) {
  runtimeCases++;
  const html = read(base, name), nodes = new Map();
  for (const tag of tags(html)) if (tag.attrs.id) nodes.set(tag.attrs.id, new Element());
  const root = new Element(), button = nodes.get('theme-toggle'), nav = new Element();
  root.scrollHeight = 3000;
  const stage = nodes.get('banner-stage'), world = nodes.get('banner-world');
  stage.clientWidth = 1440; stage.clientHeight = 280;
  nodes.get('scene-data').textContent = JSON.stringify(scene(html));
  const navHTML = /<ul class="nav__links">([\s\S]*?)<\/ul>/.exec(html)[1];
  const links = tags(navHTML).filter(tag => tag.name === 'a').map(tag => {
    const node = new Element(); node.attrs = { ...tag.attrs }; return node;
  });
  nav.children.push(...links);
  const document = Object.assign(new Element(), {
    documentElement: root, activeElement: null, hidden: false,
    getElementById: id => nodes.get(id) || null,
    querySelector: selector => { if (selector === '.article-body') return null; assert.equal(selector, '.nav'); return nav; },
    querySelectorAll: selector => { assert.equal(selector, '.nav__links a[href^="#"]'); return links.filter(link => link.attrs.href.startsWith('#')); },
    createElement: () => new Element(),
  });
  const window = Object.assign(new Element(), { scrollY: 0, innerHeight: 800,
    matchMedia: query => ({ matches: query.includes('color-scheme') ? preference.dark : query.includes('reduced-motion') ? !!preference.reduced : false,
      addEventListener() {}, addListener() {} }),
  });
  const queue = new Map(), images = [];
  let raf = 0, tick = 0, writes = 0;
  const sandbox = { document, window, console,
    Image: function () {
      const node = new Element(); images.push(node);
      Object.defineProperty(node, 'src', { set: value => { resolve(base, name, value, true); node.source = value; } });
      return node;
    },
    requestAnimationFrame: cb => { queue.set(++raf, cb); return raf; },
    cancelAnimationFrame: id => queue.delete(id),
    fetch() { throw new Error('No local or remote fetch permitted'); },
    XMLHttpRequest() { throw new Error('No XHR permitted'); },
  };
  const storage = { getItem: key => { assert.equal(key, 'nelx-theme'); if (preference.throws) throw new Error('file storage denied'); return preference.saved; },
    setItem: (key, value) => { writes++; assert.equal(key, 'nelx-theme'); assert.match(value, /^(light|dark)$/); if (preference.throws) throw new Error('file storage denied'); } };
  Object.defineProperty(sandbox, 'localStorage', { get: () => { if (preference.getterThrows) throw new Error('file storage unavailable'); return storage; } });
  const context = vm.createContext(sandbox);
  for (const code of executable(html)) new vm.Script(code).runInContext(context, { timeout: 1000 });
  const initial = !preference.throws && !preference.getterThrows && ['light', 'dark'].includes(preference.saved) ? preference.saved : preference.dark ? 'dark' : 'light';
  assert.equal(root.attrs['data-theme'], initial);
  assert.equal(button.attrs['aria-label'], initial === 'dark' ? '切换到浅色主题' : '切换到深色主题');
  button.emit('click');
  assert.equal(root.attrs['data-theme'], initial === 'light' ? 'dark' : 'light');
  button.emit('click');
  assert.equal(root.attrs['data-theme'], initial);
  assert.equal(writes, preference.getterThrows ? 0 : 2);
  assert.deepEqual(images.map(image => image.source), scene(html).layers.map(layer => layer.file));
  assert.equal(world.children.length, 4);
  assert.ok(!/NaN|Infinity/.test(world.style.transform));
  if (!behavior) return;
  function flush(limit = 400) {
    for (let i = 0; queue.size && i < limit; i++) { const tasks = [...queue.values()]; queue.clear(); tick += 16.7; for (const task of tasks) task(tick); }
  }
  window.scrollY = 250; window.emit('scroll'); flush();
  assert.ok(nav.classList.contains('nav--hidden'));
  window.scrollY = 200; window.emit('scroll'); flush();
  assert.ok(!nav.classList.contains('nav--hidden'));
  window.scrollY = 300; window.emit('scroll'); flush(); nav.emit('focusin');
  assert.ok(!nav.classList.contains('nav--hidden'));
  stage.emit('pointermove', { pointerType: 'mouse', clientX: 1440 }); flush();
  assert.equal(world.children.some(node => !node.style.transform.startsWith('translate3d(0px')), !preference.reduced);
  stage.emit('pointerleave'); flush();
  assert.ok(world.children.every(node => node.style.transform === 'translate3d(0px,0px,0)'));
  if (name === 'index.html' && links.some(l => l.attrs.href.startsWith('#'))) {
    nodes.get('about').rect.top = 80; window.emit('scroll'); flush();
    assert.equal(links[0].attrs['aria-current'], 'location');
    nodes.get('about').rect.top = -300; nodes.get('blog').rect.top = 60;
    nodes.get('notes').rect.top = 1000; nodes.get('projects').rect.top = 1500;
    window.emit('scroll'); flush();
    assert.equal(links[1].attrs['aria-current'], 'location');
    assert.ok(!('aria-current' in links[0].attrs));
  }
}

function makeCase(name) {
  const root = path.join(SCRATCH, name);
  fs.rmSync(root, { recursive: true, force: true }); fs.mkdirSync(root);
  fs.writeFileSync(path.join(root, '.fixture'), 'ISOLATED TEST FIXTURE ONLY\n');
  fs.cpSync(path.join(__dirname, 'fixtures/content'), path.join(root, 'content'), { recursive: true });
  return root;
}
function fixtureBuild(name, success = true) {
  return command(['--offline'], { BUILDER_FIXTURE: name, VERIFICATION_MODE: '1', ENVIRONMENT_SECRET_CANARY: 'ENVIRONMENT_SECRET_CANARY_OFFLINE' }, success);
}

try {
  const protectedPaths = ['index.html', 'styles.css', 'lib/content.js', 'lib/settings.js'];
  const protectedFiles = Object.fromEntries(protectedPaths.map(file => [file, fs.readFileSync(path.join(ROOT, file))]));
  const sourceContent = snapshot(path.join(ROOT, 'content')), sourceTemplates = snapshot(path.join(ROOT, 'src')), sourceAssets = snapshot(path.join(ROOT, 'assets'));
  command(['--demo']);
  const httpSnapshot = snapshot(HTTP);
  fs.mkdirSync(OUTPUT, { recursive: true }); fs.writeFileSync(path.join(OUTPUT, 'stale-private.html'), 'STALE_PRIVATE_CANARY_OFFLINE');
  command(['--offline'], { DEMO_MODE: '0' });
  const first = snapshot(OUTPUT);
  assert.equal(verifyOutput(OUTPUT), 37);
  assert.equal(Object.keys(first).length, 64);
  command(['--offline']);
  assert.deepEqual(snapshot(OUTPUT), first);
  assert.deepEqual(snapshot(HTTP), httpSnapshot);
  assert.deepEqual(Object.keys(first), Object.keys(httpSnapshot));
  for (const file of ['styles.css', 'body.css']) assert.equal(read(OUTPUT, file), read(HTTP, file), 'Offline palette bytes must match HTTP output');
  for (const [file, hash] of Object.entries(first)) if (!/\.(html|css)$/.test(file)) assert.equal(hash, httpSnapshot[file], file);
  const demoSources = /<p class="article-sources">[^\n]*<\/p>/.exec(read(HTTP, 'blog/example-reading/index.html'))?.[0];
  assert.ok(demoSources, 'Demo must exercise sources in the offline build');
  assert.ok(read(OUTPUT, 'blog/example-reading/index.html').includes(demoSources), 'Offline demo must retain the sources line and external URLs byte-for-byte');
  for (const pattern of [/<div class="title-row">[^\n]*<\/div>/, /<svg class="wavy-rule"[^\n]*<\/svg>/, /<ul class="tag-list"[^\n]*<\/ul>/]) {
    const fragment = pattern.exec(read(HTTP, 'blog/example-reading/index.html'))?.[0];
    assert.ok(fragment && read(OUTPUT, 'blog/example-reading/index.html').includes(fragment), 'Offline title annotations, divider and tags must preserve exact HTTP markup');
  }
  pass('two clean offline demo builds are byte-identical (43 files / 33 HTML); stale output removed; HTTP dist and copied assets/XML unchanged');

  const preferences = [{ saved: 'light', dark: true }, { saved: 'dark', dark: false }, { saved: 'invalid', dark: true },
    { saved: null, dark: false }, { throws: true, dark: false }, { throws: true, dark: true }, { getterThrows: true, dark: true }];
  for (const file of Object.keys(first).filter(file => file.endsWith('.html'))) {
    const emitted = read(OUTPUT, file), original = read(HTTP, file);
    assert.deepEqual(executable(emitted), executable(original), file + ' runtime scripts remain byte-identical');
    const emittedScene = scene(emitted), originalScene = scene(original);
    emittedScene.layers.forEach((layer, i) => { layer.file = originalScene.layers[i].file; });
    assert.deepEqual(emittedScene, originalScene, 'Only inline scene file paths change');
    for (const preference of preferences) runtime(OUTPUT, file, preference);
    runtime(OUTPUT, file, { dark: false }, true);
  }
  runtime(OUTPUT, 'index.html', { dark: false, reduced: true }, true);
  pass('all emitted scripts parse and match HTTP bytes; actual scripts run in Node DOM stubs at every depth; saved/system theme, storage failures, toggling, scene placement, parallax/reduced motion, nav hiding and homepage scrollspy pass');

  // Query strings do not become paths; hashes remain hashes. The Markdown
  // loader still rejects candidate query URLs under its unchanged policy.
  const urlFiles = new Set(['index.html', 'blog/index.html', 'blog/demo/index.html', 'assets/sky.png', 'styles.css', 'assets/css/theme.css']);
  const ids = new Map([['index.html', new Set(['about'])], ['blog/demo/index.html', new Set(['heading-1'])]]);
  assert.equal(offline.relativeURL('/?x=1&next=%23yes#about', 'blog/demo/index.html', urlFiles, ids), '../../index.html?x=1&next=%23yes#about');
  assert.equal(offline.relativeURL('/blog/?x=1', 'index.html', urlFiles, ids), 'blog/index.html?x=1');
  assert.equal(offline.relativeURL('#heading-1', 'blog/demo/index.html', urlFiles, ids), '#heading-1');
  assert.equal(offline.relativeURL('https://www.wikipedia.org/wiki/Demo?x=1&y=2#part', 'index.html', urlFiles, ids), 'https://www.wikipedia.org/wiki/Demo?x=1&y=2#part');
  assert.equal(offline.css('.x{background:url("/assets/sky.png")}/* url(/private.png) */', 'assets/css/theme.css', urlFiles, ids), '.x{background:url("../sky.png")}/* url(/private.png) */');
  assert.equal(offline.css('.x{background:url(../sky.png)}', 'assets/css/theme.css', urlFiles, ids), '.x{background:url(../sky.png)}');
  assert.throws(() => offline.relativeURL('//host.invalid/file', 'index.html', urlFiles, ids), /Unsafe/);
  assert.throws(() => offline.relativeURL('file:///secret', 'index.html', urlFiles, ids), /local files/);
  assert.throws(() => offline.relativeURL('/missing/', 'index.html', urlFiles, ids), /Missing offline target/);
  assert.throws(() => offline.relativeURL('/#missing', 'index.html', urlFiles, ids), /Missing offline anchor/);
  assert.throws(() => offline.css('.x{background:url(https://www.wikipedia.org/pixel.png)}', 'styles.css', urlFiles, ids), /local files/);
  assert.throws(() => offline.css('.x{background:url("bad\\escape")}', 'styles.css', urlFiles, ids), /Unsupported/);
  pass('URL behavior preserves query/fragment/external navigation; CSS URLs use the CSS directory; missing/unsafe/remote runtime targets fail closed');

  const caseName = 'offline-public', root = makeCase(caseName), fixtureOutput = path.join(root, 'offline-dist');
  const older = path.join(root, 'content/blog/fixture-older.md');
  const sourceLinks = [
    { title: 'First & "source"', url: 'https://www.wikipedia.org/wiki/Reference_one?value="<one>"&quote=\'yes\'#part' },
    { title: 'Second source', url: 'http://www.wikipedia.org/wiki/Reference_two?b=2&a=1' },
  ];
  fs.writeFileSync(older, fs.readFileSync(older, 'utf8').replace(/\r?\n---\r?\n/, `\nsources: ${JSON.stringify(sourceLinks)}\n---\n`));
  fs.appendFileSync(older, '\n[Home](/#about) [Recent](/#recent) [Category](/notes/#notes)\n\n![Local banner](/assets/sky.png)\n\n[External](https://www.wikipedia.org/wiki/Demo?x=1&y=2#part)\n\n```html\n<a href="/notes/">assets/sky.png {{ literal }}</a>\n```\n');
  for (const [slug, status, visibility, canary] of [
    ['review-only', 'review', 'public', 'OFFLINE_REVIEW_CANARY'], ['rejected-only', 'rejected', 'public', 'OFFLINE_REJECTED_CANARY'],
    ['private-demo', 'demo', 'private', 'OFFLINE_PRIVATE_DEMO_CANARY'],
  ]) {
    const record = read(root, 'content/notes/fixture-note.md').replaceAll('fixture-note', slug)
      .replace('status: "approved"', `status: "${status}"`).replace('visibility: "public"', `visibility: "${visibility}"`)
      .replace(/\r?\n---\r?\n[\s\S]*$/, `\n---\n${canary}\n[[unavailable-excluded-body]]\n`);
    fs.writeFileSync(path.join(root, 'content/notes', slug + '.md'), record);
  }
  fs.mkdirSync(path.join(root, 'dist')); fs.writeFileSync(path.join(root, 'dist/untouched.txt'), 'FIXTURE_HTTP_UNTOUCHED');
  fixtureBuild(caseName);
  assert.equal(verifyOutput(fixtureOutput, true), 12);
  const detail = read(fixtureOutput, 'blog/fixture-older/index.html');
  for (const literal of ['{{ 7 * 7 }}', '{{ process.env }}', '{{ template_inside_code }}', '[[private-canary]]', '![[missing-code-only]]',
    '&lt;a href=&quot;/notes/&quot;&gt;assets/sky.png {{ literal }}&lt;/a&gt;']) assert.ok(detail.includes(literal), 'Inert code/template text unchanged: ' + literal);
  assert.ok(detail.includes('src="../../assets/sky.png"'));
  assert.ok(detail.includes('href="../../index.html#recent"'));
  assert.ok(detail.includes('href="../../notes/index.html#notes"'));
  assert.ok(detail.includes('https://www.wikipedia.org/wiki/Demo?x=1&amp;y=2#part'));
  const sourcesLine = /<p class="article-sources">([^\n]*)<\/p>/.exec(detail)?.[1];
  assert.ok(sourcesLine, 'Offline fixture must render its sources');
  assert.equal(sourcesLine, '来源：<a href="https://www.wikipedia.org/wiki/Reference_one?value=&quot;&lt;one&gt;&quot;&amp;quote=&#39;yes&#39;#part" target="_blank" rel="noopener noreferrer">First &amp; &quot;source&quot;</a>、<a href="http://www.wikipedia.org/wiki/Reference_two?b=2&amp;a=1" target="_blank" rel="noopener noreferrer">Second source</a>');
  assert.deepEqual(tags(sourcesLine).filter(tag => tag.name === 'a').map(tag => tag.attrs), sourceLinks.map(source => ({ href: source.url, target: '_blank', rel: 'noopener noreferrer' })), 'Offline sources must retain original external URLs, queries, fragments and target/rel');
  for (const type of ['blog', 'notes', 'projects']) {
    const slug = type === 'blog' ? 'fixture-older' : type === 'notes' ? 'fixture-note' : 'fixture-project';
    assert.ok(read(fixtureOutput, `${type}/index.html`).includes(`href="${slug}/index.html"`));
    assert.ok(read(fixtureOutput, `${type}/${slug}/index.html`).includes('href="../index.html">返回'));
  }
  assert.equal(read(root, 'dist/untouched.txt'), 'FIXTURE_HTTP_UNTOUCHED');
  assert.deepEqual(snapshot(OUTPUT), first);
  assert.deepEqual(snapshot(HTTP), httpSnapshot);
  pass('marked isolated fixtures cover all categories, images, deep/home/cross-page anchors and inert code; private/draft/review/rejected/internal/environment canaries absent from every file including XML');

  const valid = fs.readFileSync(older);
  function failure(label, mutate, pattern) {
    fs.writeFileSync(older, valid); mutate();
    fs.mkdirSync(fixtureOutput, { recursive: true }); fs.writeFileSync(path.join(fixtureOutput, 'stale-private.html'), 'STALE_PRIVATE_CANARY_OFFLINE');
    const result = fixtureBuild(caseName, false);
    assert.notEqual(result.status, 0, label);
    assert.match(result.message, pattern, label + ': ' + result.message);
    assert.ok(!fs.existsSync(fixtureOutput), label + ' removes all stale/partial offline output');
    assert.deepEqual(snapshot(HTTP), httpSnapshot);
    assert.deepEqual(snapshot(OUTPUT), first);
  }
  failure('private wikilink', () => fs.appendFileSync(older, '\n[[private-canary]]\n'), /wikilink target unavailable/);
  failure('unsafe Markdown URL', () => fs.appendFileSync(older, '\n[bad](file:///secret)\n'), /public HTTP\(S\)/);
  failure('unchanged query policy', () => fs.appendFileSync(older, '\n[query](/notes/?x=1)\n'), /selected public route/);
  failure('offline remote image', () => fs.appendFileSync(older, '\n![remote](https://www.wikipedia.org/pixel.png)\n'), /Offline resources must be local files/);
  const privateFile = path.join(root, 'content/notes/private-canary.md'), privateBefore = fs.readFileSync(privateFile);
  try { failure('private structural validation', () => fs.writeFileSync(privateFile, privateBefore.toString().replace(/^title:.*\r?\n/m, '')), /missing required field title/); }
  finally { fs.writeFileSync(privateFile, privateBefore); fs.writeFileSync(older, valid); }
  fs.writeFileSync(path.join(OUTPUT, 'stale-private.html'), 'STALE_PRIVATE_CANARY_OFFLINE');
  const invalidOrigin = command(['--offline'], { SITE_URL: 'not-an-origin' }, false);
  assert.notEqual(invalidOrigin.status, 0);
  assert.match(invalidOrigin.message, /absolute public HTTP\(S\) URL/);
  assert.ok(!fs.existsSync(OUTPUT), 'A normal offline validation failure also removes all stale output');
  assert.deepEqual(snapshot(HTTP), httpSnapshot);
  command(['--offline']);
  assert.deepEqual(snapshot(OUTPUT), first);
  const unmarked = makeCase('offline-unmarked'); fs.unlinkSync(path.join(unmarked, '.fixture'));
  for (const [result, pattern] of [
    [fixtureBuild('offline-unmarked', false), /Missing isolated test fixture marker/],
    [command(['--offline'], { BUILDER_FIXTURE: '../content', VERIFICATION_MODE: '1' }, false), /safe fixture name/],
    [command(['--offline'], { BUILDER_FIXTURE: caseName }, false), /requires VERIFICATION_MODE=1/],
  ]) { assert.notEqual(result.status, 0); assert.match(result.message, pattern); }
  pass('content and post-conversion failures remove stale/partial output; existing marker/name/mode gates and both normal outputs remain isolated');

  assert.deepEqual(snapshot(OUTPUT), first);
  assert.deepEqual(snapshot(HTTP), httpSnapshot);
  assert.deepEqual(snapshot(path.join(ROOT, 'content')), sourceContent);
  assert.deepEqual(snapshot(path.join(ROOT, 'src')), sourceTemplates);
  assert.deepEqual(snapshot(path.join(ROOT, 'assets')), sourceAssets);
  for (const [file, bytes] of Object.entries(protectedFiles)) assert.deepEqual(fs.readFileSync(path.join(ROOT, file)), bytes);
  const contentRoot = path.join(ROOT, 'content');
  const demoSourceFiles = ['blog/example-reading.md', 'blog/example-workflow.md', 'notes/example-note.md', 'projects/example-project.md'];
  const importedSourceFiles = [
    'blog/ai-critical-thinking.md',
    'blog/agent-trajectory-data.md',
    'blog/fragmented-learning.md',
    'blog/testdev-aspects.md',
    'notes/workflow-for-ai-coding.md',
    'notes/agent-tools-and-verification.md',
    'notes/wwdc26-design-principles.md',
    'notes/tau-agent-architecture.md',
    'notes/tau-agent-loop.md',
    'notes/tau-agent-session.md',
    'notes/tau-agent-network.md',
    'notes/tau-agent-tools.md',
    'notes/tau-agent-safeguards.md',
    'notes/obsidian-self-study-vault.md',
    'notes/mysql-brocode-full-course.md',
    'notes/java-6092-index.md',
    'notes/java-6092-basics.md',
    'notes/java-6092-loops-arrays-classes.md',
    'notes/cs61a-index.md',
    'notes/cs61a-recursion.md',
    'notes/cs61a-sequences-abstraction-trees.md',
    'notes/cs61a-mutability-iterators-objects.md',
    'notes/cs61a-inheritance-representation.md',
    'notes/cs61a-linked-lists-efficiency.md',
    'notes/cs61a-scheme.md',
  ];
  const dataSourceFiles = ['friends.json', 'lab.json', 'profile.json', 'projects.json', 'thoughts.json'];
  const contentNames = files(contentRoot).map(file => path.relative(contentRoot, file).split(path.sep).join('/')).sort();
  assert.deepEqual(contentNames, [...demoSourceFiles, ...importedSourceFiles, ...dataSourceFiles].sort());
  for (const name of demoSourceFiles) {
    const text = fs.readFileSync(path.join(contentRoot, name), 'utf8');
    assert.match(text, /^status: demo$/m, name + ' must remain a demo example source');
    assert.match(text, /^visibility: public$/m);
  }
  for (const name of importedSourceFiles) {
    const text = fs.readFileSync(path.join(contentRoot, name), 'utf8');
    assert.match(text, /^status: approved$/m, name + ' must remain an approved imported article');
    assert.match(text, /^visibility: public$/m);
    assert.doesNotMatch(text, /^status: (?:demo|candidate)$/m);
  }
  pass('original root files/assets/templates/loader/settings and demo/approved source statuses preserved; final dist is HTTP demo and offline-dist is standalone demo');
  console.log(`PASS ${groups} offline behavior groups; ${references} resolved references; ${runtimeCases} Node runtime cases. No browser rendering/interaction tested.`);
} catch (error) {
  console.error(error.stack || error.message);
  process.exitCode = 1;
}
