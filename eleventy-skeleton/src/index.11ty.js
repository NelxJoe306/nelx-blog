'use strict';

const { escape, page, items, listRow, hero, labels } = require('./_includes/render');

module.exports = class {
  data() { return { permalink: '/index.html' }; }
  render({ site }) {
    const about = `<section class="section" id="about" aria-labelledby="about-heading">
      <h2 id="about-heading">About</h2>
      <div class="prose">
        <p>我是一名正在郑州大学读书的学生，目前求职方向是<strong>全栈开发</strong>和<strong>测试开发</strong>。喜欢音乐、模型、游戏和中长跑（参加过两回马拉松！）。现阶段在继续学习 Agent 开发、补齐前后端技术债，努力成为一名独当一面的开发者；后面也想往 AI 建模方向做点小作品。</p>
        <p class="article-meta">座右铭：One Step at a Time</p>
      </div>
    </section>`;
    const recentEntries = site.entries.filter(entry => entry.type === 'blog' || entry.type === 'notes').slice(0, 6);
    const recent = `<section class="section" id="recent" aria-labelledby="recent-heading">
      <h2 id="recent-heading">最近文章</h2>
      ${recentEntries.length ? `<ul class="plain-list">${recentEntries.map(entry => `<li>
        ${listRow(entry)}
      </li>`).join('\n')}</ul>` : '<p class="prose">尚无已核准的公开内容。</p>'}
    </section>`;
    const sections = site.types.map(type => {
      const mdEntries = site.entries.filter(entry => entry.type === type);
      let bodyHtml;
      if (type === 'projects' && !mdEntries.length && site.projectsShowcase?.projects?.length) {
        bodyHtml = `<ul class="plain-list">${site.projectsShowcase.projects.map(p => `<li>
          <span class="plain-list__meta">${escape(p.period || 'Project')}</span>
          <a href="${escape(p.repo || '/projects/')}"${p.repo ? ' target="_blank" rel="noopener noreferrer"' : ''}>${escape(p.title)}</a>
        </li>`).join('\n')}</ul>`;
      } else {
        bodyHtml = items(mdEntries.slice(0, 3), type);
      }
      return `<section class="section" id="${type}" aria-labelledby="${type}-heading">
      <h2 id="${type}-heading">${labels[type]}</h2>
      ${bodyHtml}
      <p class="listing-link"><a href="/${type}/">查看全部 ${labels[type]}</a></p>
    </section>`;
    }).join('\n');
    const eduItems = site.profile?.education || [];
    const education = eduItems.length ? `<section class="section" id="education" aria-labelledby="education-heading">
      <h2 id="education-heading">Education</h2>
      <ul class="edu-list">${eduItems.map(item => `<li class="edu-card">
        <p class="edu-card__school">${escape(item.school)}</p>
        <p class="edu-card__meta">${escape(item.degree)}</p>
        <p class="edu-card__meta">${escape(item.period)}</p>
      </li>`).join('\n')}</ul>
    </section>` : '';
    const skillGroups = site.profile?.skills || [];
    const skills = skillGroups.length ? `<section class="section" id="skills" aria-labelledby="skills-heading">
      <h2 id="skills-heading">Skills</h2>
      <div class="skills-list">${skillGroups.map(group => `<div class="skills-group">
        <span class="skills-group__label">${escape(group.category)}</span>
        <ul class="skills-group__chips">${group.items.map(skill => `<li class="skill-chip">${escape(skill)}</li>`).join('')}</ul>
      </div>`).join('\n')}</div>
    </section>` : '';
    return page(site, '笔记与实践', hero + about + recent + sections + education + skills, { home: true, description: 'Nelx 的个人博客：笔记、文章与实践记录。' });
  }
};
