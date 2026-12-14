'use strict';

const { escape, page, arrow } = require('./_includes/render');

module.exports = class {
  data() { return { permalink: '/lab/index.html' }; }
  render({ site }) {
    const items = site.lab || [];
    const cards = items.length
      ? `<ul class="card-grid card-grid--lab">${items.map(item => {
          const isExternal = item.url && /^https?:\/\//i.test(item.url);
          const links = [];
          if (item.url) {
            links.push(`<a class="lab-card__link" href="${escape(item.url)}"${isExternal ? ' target="_blank" rel="noopener noreferrer"' : ''}>查看${arrow}</a>`);
          }
          if (item.repo) {
            links.push(`<a class="lab-card__link" href="${escape(item.repo)}" target="_blank" rel="noopener noreferrer">源码${arrow}</a>`);
          }
          const tags = (item.tags || []).length
            ? `<div class="lab-card__tags">${item.tags.map(t => `<span class="list-row__tag">${escape(t)}</span>`).join('')}</div>`
            : '';
          return `<li class="lab-card">
            <div class="lab-card__head">
              <h3 class="lab-card__title">${escape(item.title)}</h3>
              <div class="lab-card__badges">
                ${item.year ? `<span class="lab-card__year">${escape(item.year)}</span>` : ''}
                ${item.status ? `<span class="lab-card__status">${escape(item.status)}</span>` : ''}
              </div>
            </div>
            <p class="lab-card__tagline">${escape(item.tagline)}</p>
            ${item.description ? `<p class="lab-card__desc">${escape(item.description)}</p>` : ''}
            <div class="lab-card__foot">
              ${tags}
              ${links.length ? `<div class="lab-card__actions">${links.join('')}</div>` : ''}
            </div>
          </li>`;
        }).join('\n')}</ul>`
      : '<p class="prose">还没有收录小东西，可以在 <code>content/lab.json</code> 中添加。</p>';

    return page(site, '小东西', `<header class="page-intro">
      <h1 id="content-title">小东西 · Lab</h1>
      <p>凭个人兴趣随手做的小工具、动效实验与玩具项目。</p>
    </header>
    <section class="section" id="lab" aria-labelledby="lab-heading">
      <h2 id="lab-heading">Lab</h2>
      ${cards}
    </section>`, { category: 'lab', description: 'Nelx 凭个人兴趣做的小东西、实验与小工具合集。' });
  }
};
