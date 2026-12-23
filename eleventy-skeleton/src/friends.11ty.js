'use strict';

const { escape, page, arrow } = require('./_includes/render');

module.exports = class {
  data() { return { permalink: '/friends/index.html' }; }
  render({ site }) {
    const friends = site.friends || [];
    const cards = friends.length
      ? `<ul class="card-grid card-grid--friends">${friends.map(item => {
          const initial = Array.from(item.name)[0] || '?';
          const avatar = item.avatar
            ? `<span class="friend-card__frame"><img class="friend-card__avatar" src="${escape(item.avatar)}" alt="${escape(item.name)}" loading="lazy" decoding="async" /></span>`
            : `<span class="friend-card__frame"><span class="friend-card__monogram" aria-hidden="true">${escape(initial)}</span></span>`;
          const seal = item.tag ? `<span class="friend-card__seal" aria-hidden="true">${escape(item.tag)}</span>` : '';
          return `<li>
            <a class="friend-card" href="${escape(item.url)}" target="_blank" rel="noopener noreferrer">
              ${seal}
              <div class="friend-card__head">
                ${avatar}
                <div class="friend-card__meta">
                  <span class="friend-card__name">${escape(item.name)}${arrow}</span>
                  <p class="friend-card__desc">${escape(item.description)}</p>
                </div>
              </div>
            </a>
          </li>`;
        }).join('\n')}</ul>`
      : '<p class="prose">还没有添加友情链接，可以在 <code>content/friends.json</code> 中补充。</p>';

    const exchange = `<section class="page-block page-block--divider" id="exchange" aria-labelledby="exchange-heading">
      <h2 class="page-block__heading" id="exchange-heading">本站信息</h2>
      <dl class="exchange-inline">
        <div><dt>站名</dt><dd>Nelx</dd></div>
        <div><dt>简介</dt><dd>个人笔记、文章与兴趣实践记录</dd></div>
        <div><dt>RSS</dt><dd><a href="/rss.xml">/rss.xml</a></dd></div>
      </dl>
    </section>`;

    return page(site, '友情链接', `<header class="page-intro">
      <p><a class="back-pill" href="/">返回首页</a></p>
      <h1 id="content-title">友情链接</h1>
      <p>一些常逛的博客、文档与朋友们的站点。</p>
    </header>
    <section class="page-block" id="friends" aria-labelledby="friends-heading">
      <h2 class="sr-only" id="friends-heading">Friends</h2>
      ${cards}
    </section>
    ${exchange}`, { category: 'friends', description: 'Nelx 的友情链接：常逛的个人博客与参考站点。' });
  }
};
