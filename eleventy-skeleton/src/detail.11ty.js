'use strict';

const { escape, page, dates, labels } = require('./_includes/render');

module.exports = class {
  data() {
    return {
      pagination: { data: 'site.entries', size: 1, alias: 'entry' },
      permalink: ({ entry }) => `${entry.url}index.html`,
    };
  }
  render({ site, entry }) {
    const back = `<a href="/${entry.type}/">返回 ${labels[entry.type]} 清單</a>`;
    return page(site, entry.title, `<article lang="${escape(entry.lang)}">
      <header class="page-intro">
        <p>${back}</p>
        <h1 id="content-title">${escape(entry.title)}</h1>
        <p>${escape(entry.summary)}</p>
        <p class="article-meta">${dates(entry)} · 更新${entry.example ? '示例日期' : '日期'}：<time datetime="${escape(entry.updated_at)}">${escape(entry.updated_at.slice(0, 10))}</time> · ${entry.tags.map(escape).join(' / ')}</p>
      </header>
      <div class="article-body">${entry.html}</div>
      ${entry.source_url ? `<p class="article-source"><a href="${escape(entry.source_url)}" rel="noopener noreferrer">公開來源</a></p>` : ''}
      <p class="return-link">${back} · <a href="/#${entry.type}">返回首頁</a></p>
    </article>`, { category: entry.type, lang: entry.lang });
  }
};
