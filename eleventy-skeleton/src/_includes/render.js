'use strict';

const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8');
const header = read('header.html'), scripts = read('scripts.html'), hero = read('hero.html');
const labels = { blog: 'Blog', notes: 'Notes', projects: 'Projects', lab: 'Lab', friends: 'Friends' };
const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const arrow = '<svg class="link-arrow" viewBox="0 0 24 16" width="24" height="16" aria-hidden="true" focusable="false"><path class="link-arrow__shaft" d="M3 8h15" /><path class="link-arrow__head" d="m13 3 5 5-5 5" /></svg>';
const demoWarning = 'DEMO／示例预览：标题、摘要、正文与日期均为示例，未经正式发布核准。';

function dates(entry) {
  return `<time class="notes-list__date" datetime="${escape(entry.published_at)}">${escape(entry.published_at.slice(0, 10))}${entry.example ? '（示例日期）' : ''}</time>`;
}

function formatListDate(value) {
  const [year, month, day] = String(value).slice(0, 10).split('-');
  return `${Number(year)}年${Number(month)}月${Number(day)}日`;
}

function listDate(entry) {
  return `<time class="list-row__date notes-list__date" datetime="${escape(entry.published_at)}">${escape(formatListDate(entry.published_at))}${entry.example ? '（示例日期）' : ''}</time>`;
}

function listRow(entry, { summary = false } = {}) {
  const extra = summary && entry.summary
    ? `<span class="list-row__summary notes-list__summary">${escape(entry.summary)}</span>`
    : '';
  const rowTags = (entry.tags || []).slice(0, 3);
  const tagsHtml = rowTags.length
    ? `<span class="list-row__tags" aria-label="标签">${rowTags.map(tag => `<span class="list-row__tag">${escape(tag)}</span>`).join('')}</span>`
    : '';
  return `<a class="list-row${extra ? ' list-row--rich' : ''}" href="${entry.url}">
    ${listDate(entry)}
    <span class="list-row__title">${escape(entry.title)}</span>
    ${tagsHtml}
    <span class="list-row__arrow" aria-hidden="true"></span>
    ${extra}
  </a>`;
}

function items(entries, type) {
  if (!entries.length) return '<p class="prose">尚无已核准的公开内容。</p>';
  if (type === 'projects') {
    return `<ul class="plain-list">${entries.map(entry => `<li>
    <span class="plain-list__meta">${escape(entry.tags[0] || labels[type])}</span>
    <a href="${entry.url}">${escape(entry.title)}${arrow}</a>
  </li>`).join('\n')}</ul>`;
  }
  return `<ul class="plain-list${type === 'notes' ? ' notes-list' : ''}">${entries.map(entry => `<li>
    ${listRow(entry, { summary: type === 'notes' })}
  </li>`).join('\n')}</ul>`;
}

function page(site, title, body, { home = false, category, lang = 'zh-Hans', description } = {}) {
  const navHref = type => {
    if (type === 'lab' || type === 'friends') return `/${type}/`;
    return home ? `#${type}` : type === 'about' ? '/#about' : `/${type}/`;
  };
  const nav = `<ul class="nav__links">${['about', 'blog', 'notes', 'projects', 'lab', 'friends'].map(type => `<li><a href="${navHref(type)}"${category === type ? ' aria-current="page"' : ''}>${type === 'about' ? 'About' : labels[type]}</a></li>`).join('')}</ul>`;
  const metaDesc = (description || 'Nelx 的个人博客：笔记、文章与实践记录。') + (site.demo ? ` ${demoWarning}` : '');
  return `<!DOCTYPE html>
<html lang="${escape(lang)}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="light dark" />
  <base href="/" />
  <title>${site.demo ? '[DEMO 示例] ' : ''}${escape(title)} — Nelx</title>
  <meta name="description" content="${escape(metaDesc)}" />
  <script>(function(){var r=document.documentElement,t;try{t=localStorage.getItem("nelx-theme");}catch(e){}if(t!=="light"&&t!=="dark"){t=window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";}r.setAttribute("data-theme",t);})();</script>
  <link rel="stylesheet" href="/styles.css" />
  <link rel="stylesheet" href="/body.css" />
  <link rel="icon" href="/assets/avatar.jpg" type="image/jpeg" />
  <link rel="apple-touch-icon" href="/assets/avatar.jpg" />
  <link rel="alternate" type="application/rss+xml" title="${site.demo ? 'DEMO 示例 RSS' : 'RSS'}${site.placeholder ? '（example.invalid 占位域名）' : ''}" href="/rss.xml" />
</head>
<body>
${header.replace('@@BRAND_HREF@@', home ? '#top' : '/').replace('@@NAV@@', nav)}
<main class="main">
  ${site.demo ? `<aside class="demo-warning" role="note">${demoWarning}</aside>` : ''}
  ${body}
</main>
<footer class="footer" id="rss">
  <p class="footer__copy">Nelx${site.demo ? ' · DEMO 示例预览' : ''}${site.placeholder ? ' · example.invalid 为占位域名' : ''}</p>
  <ul class="footer__links">
    <li><a href="/rss.xml">${site.demo ? 'DEMO RSS' : 'RSS'}</a></li>
    <li><a href="/blog/">Blog</a></li>
    <li><a href="/notes/">Notes</a></li>
    <li><a href="/projects/">Projects</a></li>
    <li><a href="/lab/">Lab</a></li>
    <li><a href="/friends/">Friends</a></li>
  </ul>
</footer>
${scripts}
</body>
</html>
`;
}

module.exports = { escape, page, items, listRow, dates, labels, hero, arrow, demoWarning };
