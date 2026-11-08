'use strict';

const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8');
const header = read('header.html'), scripts = read('scripts.html'), hero = read('hero.html');
const labels = { blog: 'Blog', notes: 'Notes', projects: 'Projects' };
const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const arrow = '<svg class="link-arrow" viewBox="0 0 24 16" width="24" height="16" aria-hidden="true" focusable="false"><path class="link-arrow__shaft" d="M3 8h15" /><path class="link-arrow__head" d="m13 3 5 5-5 5" /></svg>';
const demoWarning = 'DEMO／示例預覽：標題、摘要、正文與日期均為示例，未經正式發布核准。';

function dates(entry) {
  return `<time class="notes-list__date" datetime="${escape(entry.published_at)}">${escape(entry.published_at.slice(0, 10))}${entry.example ? '（示例日期）' : ''}</time>`;
}

function items(entries, type) {
  if (!entries.length) return '<p class="prose">尚無已核准的公開內容。</p>';
  if (type === 'blog') return entries.map(entry => `<article class="featured-item">
    <h3 class="featured-item__title"><a href="${entry.url}">${escape(entry.title)}${arrow}</a></h3>
    <p class="featured-item__desc">${escape(entry.summary)}</p>
    ${dates(entry)} <a class="btn btn--primary" href="${entry.url}">閱讀文章${entry.example ? '示例' : ''}</a>
  </article>`).join('\n');
  return `<ul class="plain-list${type === 'notes' ? ' notes-list' : ''}">${entries.map(entry => `<li>
    <span class="plain-list__meta">${escape(entry.tags[0] || labels[type])}</span>
    <a href="${entry.url}">${escape(entry.title)}${arrow}</a>
    ${type === 'notes' ? dates(entry) : ''}
    ${type === 'notes' ? `<p class="notes-list__summary">${escape(entry.summary)}</p>` : ''}
  </li>`).join('\n')}</ul>`;
}

function page(site, title, body, { home = false, category, lang = 'zh-Hant' } = {}) {
  const nav = `<ul class="nav__links">${['about', 'blog', 'notes', 'projects'].map(type => `<li><a href="${home ? '' : '/'}#${type}"${category === type ? ' aria-current="page"' : ''}>${type === 'about' ? 'About' : labels[type]}</a></li>`).join('')}</ul>`;
  return `<!DOCTYPE html>
<html lang="${escape(lang)}" data-theme="light">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <base href="/" />
  <title>${site.demo ? '[DEMO 示例] ' : ''}${escape(title)} — Nelx</title>
  <meta name="description" content="靜態內容站點骨架；個人簡介待補充。${site.demo ? escape(demoWarning) : ''}" />
  <link rel="stylesheet" href="/styles.css" />
  <link rel="stylesheet" href="/body.css" />
  <link rel="alternate" type="application/rss+xml" title="${site.demo ? 'DEMO 示例 RSS' : 'RSS'}${site.placeholder ? '（example.invalid 占位網域）' : ''}" href="/rss.xml" />
</head>
<body>
${header.replace('@@NAV@@', nav)}
<main class="main">
  ${site.demo ? `<aside class="demo-warning" role="note">${demoWarning}</aside>` : ''}
  ${body}
</main>
<footer class="footer" id="rss">
  <p class="footer__copy">Nelx${site.demo ? ' · DEMO 示例預覽' : ''}${site.placeholder ? ' · example.invalid 為占位網域' : ''}</p>
  <ul class="footer__links">
    <li><a href="/rss.xml">${site.demo ? 'DEMO RSS' : 'RSS'}</a></li>
    <li><a href="/blog/">Blog</a></li>
    <li><a href="/notes/">Notes</a></li>
    <li><a href="/projects/">Projects</a></li>
  </ul>
</footer>
${scripts}
</body>
</html>
`;
}

module.exports = { escape, page, items, dates, labels, hero, demoWarning };
