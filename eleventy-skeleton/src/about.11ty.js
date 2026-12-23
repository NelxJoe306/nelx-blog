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
      <p>个人简介占位。请由本人补充介绍。</p>
    </header>
    ${education}
    ${skills}`, { category: 'about', description: '关于 Nelx：教育背景、技术栈与个人简介。' });
  }
};
