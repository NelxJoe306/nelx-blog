'use strict';

const { escape } = require('./_includes/render');

module.exports = class {
  data() { return { permalink: '/sitemap.xml', eleventyExcludeFromCollections: true }; }
  render({ site }) {
    const urls = ['/', ...site.types.map(type => `/${type}/`), ...site.entries.map(entry => entry.url)];
    return `<?xml version="1.0" encoding="UTF-8"?>
${site.demo ? '<!-- DEMO 示例預覽；內容及日期均為示例。 -->\n' : ''}${site.placeholder ? '<!-- example.invalid 是占位網域。 -->\n' : ''}<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(url => `<url><loc>${escape(site.siteURL + url)}</loc></url>`).join('\n')}
</urlset>
`;
  }
};
