'use strict';

const { escape, demoWarning } = require('./_includes/render');

module.exports = class {
  data() { return { permalink: '/rss.xml', eleventyExcludeFromCollections: true }; }
  render({ site }) {
    const prefix = site.demo ? 'DEMO／示例 ' : '';
    const description = [site.demo ? demoWarning : '仅包含已核准的公开内容。', site.placeholder ? 'example.invalid 是占位域名；设定 SITE_URL 后才可作为实际订阅地址。' : '静态 RSS。'].join(' ');
    return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
<title>${escape(prefix + 'Nelx' + (site.placeholder ? '（占位域名）' : ''))}</title>
<link>${escape(site.siteURL + '/')}</link>
<description>${escape(description)}</description>
${site.entries.map(entry => `<item>
<title>${escape(prefix + entry.title)}</title>
<link>${escape(site.siteURL + entry.url)}</link>
<guid isPermaLink="true">${escape(site.siteURL + entry.url)}</guid>
<description>${escape((site.demo ? demoWarning + ' ' : '') + entry.summary + (entry.example ? ' 发布与更新日期均为示例。' : ''))}</description>
<pubDate>${new Date(entry.published_at.length === 10 ? entry.published_at + 'T00:00:00Z' : entry.published_at).toUTCString()}</pubDate>
</item>`).join('\n')}
</channel></rss>
`;
  }
};
