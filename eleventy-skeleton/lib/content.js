'use strict';

const fs = require('node:fs');
const path = require('node:path');
const matter = require('gray-matter');
const MarkdownIt = require('markdown-it');
const { ROOT, TYPES, settings, directory } = require('./settings');

const SAFE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const REQUIRED = ['id', 'type', 'title', 'slug', 'summary', 'tags', 'lang', 'published_at', 'updated_at', 'status', 'visibility'];
const STATUS = ['draft', 'review', 'approved', 'rejected', 'demo'];
const BASE_ROUTES = ['/', '/about/', '/blog/', '/notes/', '/thoughts/', '/projects/', '/lab/', '/friends/', '/sitemap.xml'];
let cachedSite;

function fail(context, message) { throw new Error(`Content ${context}: ${message}`); }
function text(value, context, field, limit) {
  if (typeof value !== 'string' || !value.trim() || value !== value.trim() || value.length > limit || /[\u0000-\u001f\u007f]/.test(value)) {
    fail(context, `${field} must be a nonempty trimmed string (max ${limit})`);
  }
}

function isoDate(value, context, field) {
  if (typeof value !== 'string') fail(context, `${field} must be a quoted ISO date or timestamp with timezone`);
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|[+-]\d{2}:\d{2}))?$/.exec(value);
  if (!m) fail(context, `${field} must be a valid ISO date; timestamps require a timezone`);
  const [, ys, mos, ds, hs, ms, ss, , zone] = m;
  const [year, month, day] = [Number(ys), Number(mos), Number(ds)];
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let valid = year >= 1 && month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1];
  if (hs !== undefined) {
    valid &&= Number(hs) <= 23 && Number(ms) <= 59 && Number(ss) <= 59;
    if (zone !== 'Z') {
      const hours = Number(zone.slice(1, 3)), minutes = Number(zone.slice(4));
      valid &&= hours <= 14 && minutes <= 59 && (hours !== 14 || minutes === 0);
    }
  }
  const parsed = Date.parse(hs === undefined ? `${value}T00:00:00Z` : value);
  if (!valid || !Number.isFinite(parsed)) fail(context, `${field} is not a real valid ISO date`);
  return parsed;
}

function httpURL(value, context) {
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value) || /[\s\u0000-\u001f\u007f\\]/.test(value)) fail(context, 'URL must be an absolute public HTTP(S) URL');
  let url;
  try { url = new URL(value); } catch { fail(context, 'URL must be an absolute public HTTP(S) URL'); }
  return url;
}

// No DNS/network requests. Conservatively disallow IP literals, intranet names,
// credentials and reserved local suffixes. This checks URL syntax, not provenance.
function publicURL(value, context, placeholder = false, allowExample = false) {
  const url = httpURL(value, context);
  const host = url.hostname.toLowerCase();
  const reserved = /(?:^|\.)(?:localhost|local|internal|intranet|private|corp|lan|home|onion|test|invalid|example|arpa)$/;
  const domain = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.port || !domain.test(host) ||
      (reserved.test(host) && !(placeholder && (host === 'example.invalid' || host.endsWith('.example.invalid')))) ||
      (!allowExample && /(?:^|\.)(?:example\.(?:com|org|net))$/.test(host))) {
    fail(context, 'URL must use a public hostname and HTTP(S), without credentials, IP literals or local/reserved hosts');
  }
  return url;
}

function files(base) {
  directory(base);
  const result = [];
  for (const item of fs.readdirSync(base).sort()) {
    const full = path.join(base, item), stat = fs.lstatSync(full);
    if (stat.isSymbolicLink()) fail('directory', 'symlinks are forbidden');
    if (stat.isDirectory()) result.push(...files(full));
    else if (stat.isFile() && item.endsWith('.md')) result.push(full);
  }
  return result;
}

function readRecord(filename, type) {
  // Only a bare YAML fence is accepted. gray-matter's JavaScript frontmatter
  // engine is never reachable, and candidate Markdown is never an Eleventy input.
  const raw = fs.readFileSync(filename, 'utf8').replace(/\r\n/g, '\n');
  const front = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(raw);
  if (!front || /^---/m.test(front[1])) fail(type, 'requires unambiguous bare --- YAML frontmatter fences');
  let parsed;
  try { parsed = matter(raw, { language: 'yaml' }); }
  catch { fail(type, 'invalid YAML frontmatter (duplicate keys and executable YAML tags are forbidden)'); }
  const data = parsed.data;
  if (!data || typeof data !== 'object' || Array.isArray(data)) fail(type, 'frontmatter must be a mapping');
  const context = `${type}/${typeof data.slug === 'string' && SAFE.test(data.slug) ? data.slug : '(candidate)'}`;
  for (const field of REQUIRED) {
    if (!Object.hasOwn(data, field)) fail(context, `missing required field ${field}`);
  }
  for (const field of ['id', 'slug']) {
    if (typeof data[field] !== 'string' || data[field].length > 80 || !SAFE.test(data[field])) fail(context, `${field} must be a safe lowercase hyphenated identifier`);
  }
  if (!TYPES.includes(data.type)) fail(context, 'type must be blog, notes or projects');
  if (data.type !== type) fail(context, 'type does not match candidate directory; move the file to its declared type');
  for (const field of ['title', 'summary']) text(data[field], context, field, field === 'title' ? 160 : 500);
  if (!Array.isArray(data.tags) || data.tags.length > 20 || new Set(data.tags).size !== data.tags.length) fail(context, 'tags must be a unique string array (max 20)');
  for (const tag of data.tags) text(tag, context, 'tag', 40);
  if (typeof data.lang !== 'string' || !/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(data.lang)) fail(context, 'lang must be a language tag such as zh-Hans or en');
  if (!STATUS.includes(data.status)) fail(context, 'invalid status');
  if (!['public', 'private'].includes(data.visibility)) fail(context, 'visibility must be public or private');
  const published = isoDate(data.published_at, context, 'published_at');
  const updated = isoDate(data.updated_at, context, 'updated_at');
  if (updated < published) fail(context, 'updated_at cannot precede published_at');
  if (Object.hasOwn(data, 'source_url')) publicURL(data.source_url, context);
  if (Object.hasOwn(data, 'sources')) {
    const sourceContext = `${path.relative(ROOT, filename)} sources`;
    if (!Array.isArray(data.sources)) fail(sourceContext, 'must be a list of {title, url}');
    data.sources.forEach((source, index) => {
      const itemContext = `${sourceContext}[${index}]`;
      if (!source || typeof source !== 'object' || Array.isArray(source)) fail(itemContext, 'must be a mapping with title and url');
      if (typeof source.title !== 'string' || !source.title.trim()) fail(itemContext, 'title must be a nonempty string');
      publicURL(source.url, `${itemContext}.url`, false, data.status === 'demo');
    });
  }
  return { data, body: parsed.content, context, published };
}

function assetPaths() {
  const result = new Set(['/styles.css', '/body.css']);
  function visit(base) {
    directory(base);
    for (const name of fs.readdirSync(base).sort()) {
      const full = path.join(base, name), stat = fs.lstatSync(full);
      if (stat.isSymbolicLink()) fail('assets', 'symlinks are forbidden');
      if (stat.isDirectory()) visit(full);
      else if (stat.isFile()) result.add('/' + path.relative(ROOT, full).split(path.sep).join('/'));
    }
  }
  visit(path.join(ROOT, 'assets'));
  return result;
}

function destination(value, entry, routes, assets) {
  let decoded = value;
  try {
    for (let i = 0; i < 4; i++) {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
    }
  } catch { fail(entry.url, 'invalid URL encoding'); }
  if (/[\s\u0000-\u001f\u007f\\]/.test(decoded) || decoded.startsWith('//')) fail(entry.url, 'unsafe Markdown URL');
  if (/^[a-z][a-z0-9+.-]*:/i.test(decoded)) {
    return { href: publicURL(decoded, entry.url).href, local: false };
  }
  const url = new URL(decoded, 'https://local.invalid' + entry.url);
  if (url.origin !== 'https://local.invalid' || url.search || (!routes.has(url.pathname) && !assets.has(url.pathname))) {
    fail(entry.url, 'Markdown link must target a selected public route, existing asset or public HTTP(S) URL');
  }
  return { href: url.pathname + url.hash, local: true, path: url.pathname, fragment: decodeURIComponent(url.hash.slice(1)) };
}

function renderBody(body, entry, targets, routes, assets, links) {
  const md = new MarkdownIt({ html: false, linkify: false, typographer: false });
  md.validateLink = value => { destination(value, entry, routes, assets); return true; };
  md.inline.ruler.before('link', 'public_wikilink', (state, silent) => {
    const start = state.pos;
    const embed = state.src.startsWith('![[', start);
    if (!embed && !state.src.startsWith('[[', start)) return false;
    const end = state.src.indexOf(']]', start + (embed ? 3 : 2));
    if (end < 0) return false;
    const source = state.src.slice(start + (embed ? 3 : 2), end);
    const [slug, ...alias] = source.split('|');
    const target = SAFE.test(slug) && targets.get(slug);
    if (!target) fail(entry.url, `wikilink${embed ? ' embed' : ''} target unavailable: use a selected public slug in the current mode`);
    if (!silent) {
      const open = state.push('link_open', 'a', 1);
      open.attrSet('href', target.url);
      const label = state.push('text', '', 0);
      label.content = (embed ? '参照：' : '') + (alias.length ? alias.join('|') : target.title);
      state.push('link_close', 'a', -1);
    }
    state.pos = end + 2;
    return true;
  });
  let heading = 0;
  const toc = [];
  const ids = new Set(['top', 'content-title', 'theme-toggle', 'banner-stage', 'banner-world', 'scene-data', 'rss']);
  md.core.ruler.after('inline', 'public_projection', state => {
    function visit(tokens) {
      for (let i = 0; i < tokens.length; i++) {
        const token = tokens[i];
        if (token.type === 'heading_open') {
          const id = `heading-${++heading}`;
          token.attrSet('id', id); ids.add(id);
          const level = Number(token.tag.slice(1));
          const inline = tokens[i + 1];
          const label = inline && inline.type === 'inline'
            ? (inline.children || []).filter(t => t.type === 'text' || t.type === 'code_inline').map(t => t.content).join('').trim()
            : '';
          if ((level === 2 || level === 3) && label) toc.push(Object.freeze({ level, id, text: label }));
        }
        if (token.type === 'link_open' || token.type === 'image') {
          const attr = token.type === 'image' ? 'src' : 'href';
          const target = destination(token.attrGet(attr), entry, routes, assets);
          token.attrSet(attr, target.href);
          if (token.type === 'image') {
            token.attrSet('loading', 'lazy');
            token.attrSet('decoding', 'async');
          }
          if (target.local) links.push({ from: entry.url, ...target });
        }
        if (token.children) visit(token.children);
      }
    }
    visit(state.tokens);
  });
  const html = md.render(body);
  const plain = html.replace(/<[^>]+>/g, ' ');
  const cjk = (plain.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) || []).length;
  const latin = (plain.replace(/[\u4e00-\u9fff\u3400-\u4dbf]/g, ' ').match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) || []).length;
  const wordCount = cjk + latin;
  const readingMinutes = Math.max(1, Math.round(wordCount / 320));
  return { html, ids, toc: Object.freeze(toc), wordCount, readingMinutes };
}

function loadJsonList(filePath, label, validateItem) {
  if (!fs.existsSync(filePath)) return Object.freeze([]);
  const stat = fs.lstatSync(filePath);
  if (stat.isSymbolicLink() || !stat.isFile()) fail(label, 'must be a regular JSON file');
  let list;
  try { list = JSON.parse(fs.readFileSync(filePath, 'utf8')); }
  catch { fail(label, 'invalid JSON'); }
  if (!Array.isArray(list)) fail(label, 'must be a JSON array');
  return Object.freeze(list.map((item, idx) => validateItem(item, `${label}[${idx}]`)));
}

function loadFriends(contentDir, assets) {
  return loadJsonList(path.join(contentDir, 'friends.json'), 'friends.json', (item, ctx) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) fail(ctx, 'must be an object');
    text(item.name, ctx, 'name', 80);
    text(item.description, ctx, 'description', 240);
    const url = publicURL(item.url, `${ctx}.url`).href;
    let avatar;
    if (item.avatar !== undefined) {
      if (typeof item.avatar !== 'string' || !assets.has(item.avatar)) fail(ctx, 'avatar must be an existing local /assets/ path');
      avatar = item.avatar;
    }
    let tag;
    if (item.tag !== undefined) { text(item.tag, ctx, 'tag', 30); tag = item.tag; }
    return Object.freeze({ name: item.name, url, description: item.description, ...(avatar ? { avatar } : {}), ...(tag ? { tag } : {}) });
  });
}

function loadLab(contentDir, routes) {
  return loadJsonList(path.join(contentDir, 'lab.json'), 'lab.json', (item, ctx) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) fail(ctx, 'must be an object');
    text(item.title, ctx, 'title', 100);
    text(item.tagline, ctx, 'tagline', 240);
    const out = { title: item.title, tagline: item.tagline };
    if (item.description !== undefined) { text(item.description, ctx, 'description', 500); out.description = item.description; }
    if (item.year !== undefined) { text(item.year, ctx, 'year', 20); out.year = item.year; }
    if (item.status !== undefined) { text(item.status, ctx, 'status', 20); out.status = item.status; }
    if (item.tags !== undefined) {
      if (!Array.isArray(item.tags) || item.tags.length > 8) fail(ctx, 'tags must be an array (max 8)');
      item.tags.forEach(t => text(t, ctx, 'tag', 30));
      out.tags = Object.freeze([...item.tags]);
    } else { out.tags = Object.freeze([]); }
    if (item.url !== undefined) {
      out.url = routes.has(item.url) ? item.url : publicURL(item.url, `${ctx}.url`).href;
    }
    if (item.repo !== undefined) {
      out.repo = publicURL(item.repo, `${ctx}.repo`).href;
    }
    return Object.freeze(out);
  });
}

function loadProfile(contentDir) {
  const filePath = path.join(contentDir, 'profile.json');
  if (!fs.existsSync(filePath)) return Object.freeze({ education: Object.freeze([]), skills: Object.freeze([]) });
  const stat = fs.lstatSync(filePath);
  if (stat.isSymbolicLink() || !stat.isFile()) fail('profile.json', 'must be a regular JSON file');
  let raw;
  try { raw = JSON.parse(fs.readFileSync(filePath, 'utf8')); }
  catch { fail('profile.json', 'invalid JSON'); }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) fail('profile.json', 'must be a JSON object');
  const eduRaw = raw.education ?? [];
  const skillsRaw = raw.skills ?? [];
  if (!Array.isArray(eduRaw)) fail('profile.json', 'education must be an array');
  if (!Array.isArray(skillsRaw)) fail('profile.json', 'skills must be an array');
  const education = eduRaw.map((item, idx) => {
    const ctx = `profile.json education[${idx}]`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) fail(ctx, 'must be an object');
    text(item.school, ctx, 'school', 100);
    text(item.degree, ctx, 'degree', 140);
    text(item.period, ctx, 'period', 60);
    return Object.freeze({ school: item.school, degree: item.degree, period: item.period });
  });
  const skills = skillsRaw.map((group, idx) => {
    const ctx = `profile.json skills[${idx}]`;
    if (!group || typeof group !== 'object' || Array.isArray(group)) fail(ctx, 'must be an object');
    text(group.category, ctx, 'category', 40);
    if (!Array.isArray(group.items) || group.items.length > 24) fail(ctx, 'items must be an array (max 24)');
    group.items.forEach(t => text(t, ctx, 'item', 40));
    return Object.freeze({ category: group.category, items: Object.freeze([...group.items]) });
  });
  return Object.freeze({ education: Object.freeze(education), skills: Object.freeze(skills) });
}

function loadProjectsShowcase(contentDir) {
  const filePath = path.join(contentDir, 'projects.json');
  if (!fs.existsSync(filePath)) return Object.freeze({ projects: Object.freeze([]), learnings: Object.freeze([]) });
  const stat = fs.lstatSync(filePath);
  if (stat.isSymbolicLink() || !stat.isFile()) fail('projects.json', 'must be a regular JSON file');
  let raw;
  try { raw = JSON.parse(fs.readFileSync(filePath, 'utf8')); }
  catch { fail('projects.json', 'invalid JSON'); }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) fail('projects.json', 'must be a JSON object');
  const projRaw = raw.projects ?? [];
  const learnRaw = raw.learnings ?? [];
  if (!Array.isArray(projRaw) || !Array.isArray(learnRaw)) fail('projects.json', 'projects and learnings must be arrays');
  const projects = projRaw.map((item, idx) => {
    const ctx = `projects.json projects[${idx}]`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) fail(ctx, 'must be an object');
    text(item.title, ctx, 'title', 100);
    text(item.description, ctx, 'description', 400);
    const out = { title: item.title, description: item.description };
    if (item.period !== undefined) { text(item.period, ctx, 'period', 40); out.period = item.period; }
    if (item.tags !== undefined) {
      if (!Array.isArray(item.tags) || item.tags.length > 10) fail(ctx, 'tags must be an array (max 10)');
      item.tags.forEach(t => text(t, ctx, 'tag', 30));
      out.tags = Object.freeze([...item.tags]);
    } else { out.tags = Object.freeze([]); }
    if (item.repo !== undefined) out.repo = publicURL(item.repo, `${ctx}.repo`).href;
    return Object.freeze(out);
  });
  const learnings = learnRaw.map((item, idx) => {
    const ctx = `projects.json learnings[${idx}]`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) fail(ctx, 'must be an object');
    text(item.title, ctx, 'title', 100);
    text(item.description, ctx, 'description', 300);
    const out = { title: item.title, description: item.description };
    if (item.repo !== undefined) out.repo = publicURL(item.repo, `${ctx}.repo`).href;
    return Object.freeze(out);
  });
  return Object.freeze({ projects: Object.freeze(projects), learnings: Object.freeze(learnings) });
}

function loadThoughts(contentDir) {
  return loadJsonList(path.join(contentDir, 'thoughts.json'), 'thoughts.json', (item, ctx) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) fail(ctx, 'must be an object');
    isoDate(item.date, ctx, 'date');
    text(item.content, ctx, 'content', 1000);
    let tags = [];
    if (item.tags !== undefined) {
      if (!Array.isArray(item.tags) || item.tags.length > 8) fail(ctx, 'tags must be an array (max 8)');
      item.tags.forEach(t => text(t, ctx, 'tag', 30));
      tags = [...item.tags];
    }
    return Object.freeze({ date: item.date, content: item.content, tags: Object.freeze(tags) });
  });
}

function loadSite() {
  if (cachedSite) return cachedSite;
  const config = settings();
  const domain = publicURL(config.siteURL, 'SITE_URL', true);
  if (domain.pathname !== '/' || domain.search || domain.hash) fail('SITE_URL', 'must be an origin with no path, query or fragment');
  directory(config.content);
  const records = TYPES.flatMap(type => files(path.join(config.content, type)).map(file => readRecord(file, type)));
  const ids = new Set(), slugs = new Set();
  for (const { data, context } of records) {
    if (ids.has(data.id)) fail(context, 'duplicate id globally');
    if (slugs.has(data.slug)) fail(context, 'duplicate slug globally (including private and unapproved candidates)');
    ids.add(data.id); slugs.add(data.slug);
  }
  // Selection happens before any body rendering or public object construction.
  const selected = records.filter(({ data }) => data.visibility === 'public' && (data.status === 'approved' || (config.demo && data.status === 'demo')));
  selected.sort((a, b) => b.published - a.published || (a.data.id < b.data.id ? -1 : a.data.id > b.data.id ? 1 : 0));
  const entries = selected.map(({ data }) => Object.freeze({
    id: data.id, type: data.type, title: data.title, slug: data.slug, summary: data.summary,
    tags: Object.freeze([...data.tags]), lang: data.lang, published_at: data.published_at, updated_at: data.updated_at,
    ...(data.source_url ? { source_url: publicURL(data.source_url, `${data.type}/${data.slug}`).href } : {}),
    ...(data.sources ? { sources: Object.freeze(data.sources.map(({ title, url }) => Object.freeze({ title, url }))) } : {}),
    url: `/${data.type}/${data.slug}/`, example: data.status === 'demo',
  }));
  const routes = new Set([...BASE_ROUTES, ...entries.map(e => e.url)]), assets = assetPaths();
  const targets = new Map(entries.map(entry => [entry.slug, entry]));
  const anchors = new Map(), links = [];
  anchors.set('/', new Set(['top', 'about', 'about-heading', 'recent', 'recent-heading', 'blog', 'blog-heading', 'notes', 'notes-heading', 'projects', 'projects-heading', 'education', 'education-heading', 'skills', 'skills-heading', 'hero-name', 'rss']));
  anchors.set('/about/', new Set(['top', 'content-title', 'education', 'education-heading', 'skills', 'skills-heading', 'rss']));
  anchors.set('/thoughts/', new Set(['top', 'content-title', 'thoughts', 'thoughts-heading', 'rss']));
  anchors.set('/friends/', new Set(['top', 'content-title', 'friends', 'friends-heading', 'exchange', 'exchange-heading', 'rss']));
  anchors.set('/lab/', new Set(['top', 'content-title', 'lab', 'lab-heading', 'rss']));
  for (const type of TYPES) anchors.set(`/${type}/`, new Set(['top', type, `${type}-heading`, 'content-title', 'learnings', 'learnings-heading', 'projects-entries', 'projects-entries-heading', 'rss']));
  const projected = entries.map((entry, i) => {
    const { html, ids, toc, wordCount, readingMinutes } = renderBody(selected[i].body, entry, targets, routes, assets, links);
    anchors.set(entry.url, ids);
    return Object.freeze({ ...entry, html, toc, wordCount, readingMinutes });
  });
  for (const link of links) {
    if (link.fragment && !anchors.get(link.path)?.has(link.fragment)) fail(link.from, 'unresolved public anchor fragment');
  }
  const friends = loadFriends(config.content, assets);
  const lab = loadLab(config.content, routes);
  const profile = loadProfile(config.content);
  const projectsShowcase = loadProjectsShowcase(config.content);
  const thoughts = loadThoughts(config.content);
  cachedSite = Object.freeze({
    entries: Object.freeze(projected), types: TYPES, articleTypes: Object.freeze(['blog', 'notes']), demo: config.demo,
    friends, lab, profile, projectsShowcase, thoughts,
    siteURL: domain.origin, placeholder: domain.hostname.endsWith('.invalid'),
  });
  return cachedSite;
}

module.exports = { loadSite };
