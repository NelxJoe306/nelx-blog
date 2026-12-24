'use strict';

const { escape } = require('./_includes/render');

module.exports = class {
  data() { return { permalink: '/sitemap.xml', eleventyExcludeFromCollections: true }; }
  render({ site }) {
    const urls = ['/', '/about/', ...site.types.map(type => `/${type}/`), '/thoughts/', '/lab/', '/friends/', ...site.entries.map(entry => entry.url)];
    return `<?xml version="1.0" encoding="UTF-8"?>
${site.demo ? '<!-- DEMO 示例预览；内容及日期均为示例。 -->\n' : ''}${site.placeholder ? '<!-- example.invalid 是占位域名。 -->\n' : ''}<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(url => `<url><loc>${escape(site.siteURL + url)}</loc></url>`).join('\n')}
</urlset>
`;
  }
};
