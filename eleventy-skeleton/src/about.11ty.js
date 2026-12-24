'use strict';

const { escape, page } = require('./_includes/render');

module.exports = class {
  data() { return { permalink: '/about/index.html' }; }
  render({ site }) {
    const eduItems = site.profile?.education || [];
    const skillGroups = site.profile?.skills || [];
    const education = eduItems.length
      ? `<section class="section" id="education" aria-labelledby="education-heading">
          <h2 id="education-heading">Education</h2>
          <ul class="edu-list">${eduItems.map(item => `<li class="edu-card">
            <p class="edu-card__school">${escape(item.school)}</p>
            <p class="edu-card__meta">${escape(item.degree)}</p>
            <p class="edu-card__meta">${escape(item.period)}</p>
          </li>`).join('\n')}</ul>
        </section>`
      : '';
    const skills = skillGroups.length
      ? `<section class="section" id="skills" aria-labelledby="skills-heading">
          <h2 id="skills-heading">Skills</h2>
          <div class="skills-list">${skillGroups.map(group => `<div class="skills-group">
            <span class="skills-group__label">${escape(group.category)}</span>
            <ul class="skills-group__chips">${group.items.map(skill => `<li class="skill-chip">${escape(skill)}</li>`).join('')}</ul>
          </div>`).join('\n')}</div>
        </section>`
      : '';

    return page(site, 'About', `<header class="page-intro">
      <p><a class="back-pill" href="/">Back</a></p>
      <h1 id="content-title">About</h1>
      <p>我是一名正在郑州大学读书的学生，目前求职方向是<strong>全栈开发</strong>和<strong>测试开发</strong>。喜欢音乐、模型、游戏和中长跑（参加过两回马拉松！）。现阶段在继续学习 Agent 开发、补齐前后端技术债，努力成为一名独当一面的开发者；后面也想往 AI 建模方向做点小作品。</p>
      <p class="article-meta">座右铭：One Step at a Time</p>
    </header>
    ${education}
    ${skills}`, { category: 'about', description: '关于 Nelx：郑州大学在读学生，求职方向全栈开发与测试开发，专注 Agent 开发与工程实践。One Step at a Time。' });
  }
};
