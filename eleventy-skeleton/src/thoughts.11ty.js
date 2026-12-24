'use strict';

const { escape, page, formatListDate } = require('./_includes/render');

module.exports = class {
  data() { return { permalink: '/thoughts/index.html' }; }
  render({ site }) {
    const items = site.thoughts || [];
    const list = items.length
      ? `<ul class="thoughts-list">${items.map(item => {
          const tags = (item.tags || []).length
            ? `<div class="post-card__tags">${item.tags.map(t => `<span class="post-card__tag">${escape(t)}</span>`).join('')}</div>`
            : '';
          return `<li class="thought-card">
            <time class="post-card__date" datetime="${escape(item.date)}">${escape(formatListDate(item.date))}</time>
            <p class="thought-card__body">${escape(item.content)}</p>
            ${tags}
          </li>`;
        }).join('\n')}</ul>`
      : '<p class="prose">还没有写随想，可以在 <code>content/thoughts.json</code> 中随时记录。</p>';

    return page(site, '随想', `<header class="page-intro">
      <p><a class="back-pill" href="/">Back</a></p>
      <h1 id="content-title">随想 · Thoughts</h1>
      <p>零散的技术念头、日常观察与不成篇的短记录。</p>
    </header>
    <section class="page-block" id="thoughts" aria-labelledby="thoughts-heading">
      <h2 class="sr-only" id="thoughts-heading">Thoughts</h2>
      ${list}
    </section>`, { category: 'thoughts', description: 'Nelx 的随想与短记录。' });
  }
};
