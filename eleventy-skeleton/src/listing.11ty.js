'use strict';

const { escape, page, labels, formatListDate } = require('./_includes/render');

const clockIcon = '<svg class="post-card__icon" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>';
const tagIcon = '<svg class="tags-sidebar__icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M20.59 13.41 13.42 20.58a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82Z" /><circle cx="7" cy="7" r="1.2" /></svg>';

module.exports = class {
  data() {
    return {
      pagination: { data: 'site.articleTypes', size: 1, alias: 'category' },
      permalink: ({ category }) => `/${category}/index.html`,
    };
  }
  render({ site, category }) {
    const descriptions = {
      blog: 'Nelx 的 Blog 文章列表。',
      notes: 'Nelx 的学习与工程 Notes 笔记列表。',
    };
    const entries = site.entries.filter(entry => entry.type === category);
    const tagCounts = new Map();
    for (const entry of entries) {
      for (const tag of entry.tags || []) tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
    }
    const allTags = [...tagCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hans'));

    const cards = entries.length
      ? `<ul class="post-card-list" id="post-card-list">${entries.map(entry => {
          const tagsAttr = (entry.tags || []).join('|');
          const tagsHtml = (entry.tags || []).length
            ? `<div class="post-card__tags">${entry.tags.map(t => `<span class="post-card__tag">${escape(t)}</span>`).join('')}</div>`
            : '';
          const readTime = entry.readingMinutes
            ? `<p class="post-card__read">${clockIcon}<span>${entry.readingMinutes} min read</span></p>`
            : '';
          return `<li data-tags="${escape(tagsAttr)}">
            <a class="post-card" href="${entry.url}">
              <time class="post-card__date" datetime="${escape(entry.published_at)}">${escape(formatListDate(entry.published_at))}${entry.example ? '（示例日期）' : ''}</time>
              <div class="post-card__head">
                <h2 class="post-card__title">${escape(entry.title)}</h2>
                <span class="post-card__arrow" aria-hidden="true">›</span>
              </div>
              <p class="post-card__summary">${escape(entry.summary)}</p>
              ${readTime}
              ${tagsHtml}
            </a>
          </li>`;
        }).join('\n')}</ul>`
      : '<p class="prose">尚无已核准的公开内容。</p>';

    const sidebar = allTags.length
      ? `<aside class="tags-sidebar" aria-label="文章标签筛选">
          <h2 class="tags-sidebar__heading">${tagIcon}<span>Tags</span></h2>
          <div class="tags-sidebar__list" id="tag-filter-list">
            ${allTags.map(([tag, count]) => `<button type="button" class="tag-filter-btn" data-tag="${escape(tag)}" aria-pressed="false">${escape(tag)}<span class="tag-filter-btn__count">${count}</span></button>`).join('\n')}
          </div>
        </aside>`
      : '';

    return page(site, labels[category], `<header class="page-intro">
      <p><a class="back-pill" href="/">Back</a></p>
      <h1 id="content-title">${labels[category]}</h1>
      <p class="listing-meta" id="listing-count">Showing ${entries.length} of ${entries.length} ${category === 'blog' ? 'posts' : 'notes'}</p>
    </header>
    <div class="listing-layout${sidebar ? ' listing-layout--with-tags' : ''}" id="${category}">
      <section class="listing-main" aria-labelledby="content-title">
        ${cards}
      </section>
      ${sidebar}
    </div>`, { category, description: descriptions[category] });
  }
};
