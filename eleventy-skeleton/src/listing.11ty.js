'use strict';

const { page, items, labels } = require('./_includes/render');

module.exports = class {
  data() {
    return {
      pagination: { data: 'site.types', size: 1, alias: 'category' },
      permalink: ({ category }) => `/${category}/index.html`,
    };
  }
  render({ site, category }) {
    return page(site, labels[category], `<div class="page-intro">
      <p><a href="/#${category}">返回首页 ${labels[category]}</a></p>
      <h1 id="content-title">${labels[category]}</h1>
    </div>
    <section class="section" id="${category}" aria-labelledby="${category}-heading">
      <h2 id="${category}-heading">${labels[category]}</h2>
      ${items(site.entries.filter(entry => entry.type === category), category)}
    </section>`, { category });
  }
};
