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
    const back = `<a class="back-pill" href="/${entry.type}/">返回 ${labels[entry.type]} 列表</a>`;
    const demo = site.demo && entry.example;
    const readingDemo = demo && entry.id === 'demo-blog-reading' && entry.slug === 'example-reading';
    const marker = '<span class="marker"><span class="marker__text">静态阅读</span><svg class="marker__stroke" viewBox="0 0 120 16" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="M2 10.5 C 22 13.8, 48 8.2, 72 11.2 S 102 14, 118 9.8" fill="none" stroke="#E8A94B" stroke-width="9.5" stroke-linecap="round" opacity="0.62" /></svg></span>';
    const title = readingDemo ? escape(entry.title).replace('静态阅读', marker) : escape(entry.title);
    const heading = `<h1 id="content-title">${title}</h1>`;
    const wavyRule = '<svg class="wavy-rule" viewBox="0 0 640 18" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="M2 10 C 28 4, 52 16, 84 9.5 S 140 4, 176 11 S 236 16, 276 8.5 S 340 4, 384 11 S 448 16.5, 500 8 S 572 4, 638 11" fill="none" stroke="#2B2F36" stroke-width="1.6" stroke-linecap="round" opacity="0.32" /></svg>';
    // Only this demo gets a divider; Markdown HTML and production projection stay unchanged.
    const body = readingDemo ? entry.html.replace('</blockquote>', `</blockquote>\n${wavyRule}`) : entry.html;
    const readingInfo = entry.wordCount ? ` · 约 ${entry.readingMinutes} 分钟（${entry.wordCount.toLocaleString('en-US')} 字）` : '';
    const sourcesInner = entry.sources?.length
      ? entry.sources.map(source => `<a href="${escape(source.url)}" target="_blank" rel="noopener noreferrer">${escape(source.title)}</a>`).join('、')
      : '';
    const sourcesHtml = !sourcesInner ? '' : entry.sources.length > 2
      ? `\n        <details class="article-sources-fold"><summary class="article-sources-fold__summary">来源（${entry.sources.length} 篇参考）</summary><p class="article-sources">来源：${sourcesInner}</p></details>`
      : `\n        <p class="article-sources">来源：${sourcesInner}</p>`;
    const hasToc = Boolean(entry.toc && entry.toc.length >= 2);
    const tocItems = hasToc
      ? entry.toc.map(item => `<li class="article-toc__item article-toc__item--h${item.level}"><a href="${entry.url}#${escape(item.id)}">${escape(item.text)}</a></li>`).join('')
      : '';
    const tocMobile = hasToc
      ? `<details class="article-toc article-toc--mobile">
        <summary class="article-toc__summary">目录（${entry.toc.length} 节）</summary>
        <ol class="article-toc__list">${tocItems}</ol>
      </details>`
      : '';
    const tocDesktop = hasToc
      ? `<aside class="article-toc-aside" aria-label="文章目录">
        <p class="article-toc__title">TABLE OF CONTENTS</p>
        <ol class="article-toc__list">${tocItems}</ol>
      </aside>`
      : '';
    return page(site, entry.title, `<article class="article-layout${hasToc ? ' article-layout--with-toc' : ''}" lang="${escape(entry.lang)}">
      <div class="article-main">
      <header class="page-intro">
        <p>${back}</p>
        ${demo ? `<div class="title-row">${heading}<span class="stamp" title="示例标记" aria-hidden="true">新</span></div>` : heading}
        <p class="article-summary">${escape(entry.summary)}</p>
        <p class="article-meta">${dates(entry)} · 更新${entry.example ? '示例日期' : '日期'}：<time datetime="${escape(entry.updated_at)}">${escape(entry.updated_at.slice(0, 10))}</time>${readingInfo}</p>${sourcesHtml}
        ${entry.tags.length ? `<ul class="tag-list" aria-label="文章标签">${entry.tags.map(tag => `<li><span class="tag">${escape(tag)}</span></li>`).join('')}</ul>` : ''}
      </header>
      ${tocMobile}
      <div class="article-body">${body}</div>
      ${entry.source_url ? `<p class="article-source"><a href="${escape(entry.source_url)}" rel="noopener noreferrer">公开来源</a></p>` : ''}
      <p class="return-link">${back} · <a href="/#${entry.type}">返回首页</a></p>
      </div>
      ${tocDesktop}
    </article>`, { category: entry.type, lang: entry.lang, description: entry.summary });
  }
};
