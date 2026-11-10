'use strict';

const { escape, page, items, dates, hero, labels } = require('./_includes/render');

module.exports = class {
  data() { return { permalink: '/index.html' }; }
  render({ site }) {
    const about = `<section class="section" id="about" aria-labelledby="about-heading">
      <h2 id="about-heading">About</h2>
      <div class="prose"><p>个人简介占位。请由本人补充介绍。</p></div>
    </section>`;
    const recentEntries = site.entries.filter(entry => entry.type === 'blog' || entry.type === 'notes').slice(0, 6);
    const recent = `<section class="section" id="recent" aria-labelledby="recent-heading">
      <h2 id="recent-heading">最近文章</h2>
      ${recentEntries.length ? `<ul class="plain-list notes-list">${recentEntries.map(entry => `<li>
        <span class="plain-list__meta">${labels[entry.type]}</span>
        <a href="${entry.url}">${escape(entry.title)}</a>
        ${dates(entry)}
      </li>`).join('\n')}</ul>` : '<p class="prose">尚无已核准的公开内容。</p>'}
    </section>`;
    const sections = site.types.map(type => `<section class="section" id="${type}" aria-labelledby="${type}-heading">
      <h2 id="${type}-heading">${labels[type]}</h2>
      ${items(site.entries.filter(entry => entry.type === type).slice(0, 3), type)}
      <p class="listing-link"><a href="/${type}/">查看全部 ${labels[type]}</a></p>
    </section>`).join('\n');
    return page(site, '笔记与实践', hero + about + recent + sections, { home: true });
  }
};
