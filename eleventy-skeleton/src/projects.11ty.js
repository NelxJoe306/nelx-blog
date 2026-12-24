'use strict';

const { escape, page, items } = require('./_includes/render');

const githubIcon = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M9 19c-4.3 1.3-4.3-2.2-6-2.7m12 5v-3.4c0-1 .1-1.4-.5-2 3.1-.4 6.3-1.5 6.3-7A5.4 5.4 0 0 0 19.3 5c.2-.9.2-2.1-.2-3 0 0-1.2-.4-3.8 1.4a13 13 0 0 0-6.6 0C6.1 1.6 4.9 2 4.9 2c-.4.9-.4 2.1-.2 3a5.4 5.4 0 0 0-1.5 3.9c0 5.5 3.2 6.6 6.3 7-.6.6-.6 1.2-.5 2v3.4" /></svg>';

module.exports = class {
  data() { return { permalink: '/projects/index.html' }; }
  render({ site }) {
    const showcase = site.projectsShowcase || { projects: [], learnings: [] };
    const mdEntries = site.entries.filter(entry => entry.type === 'projects');

    const projectCards = showcase.projects.length
      ? `<ul class="card-grid card-grid--projects">${showcase.projects.map(item => {
          const tags = (item.tags || []).length
            ? `<div class="lab-card__tags">${item.tags.map(t => `<span class="list-row__tag">${escape(t)}</span>`).join('')}</div>`
            : '';
          const repoBtn = item.repo
            ? `<a class="icon-circle-btn" href="${escape(item.repo)}" target="_blank" rel="noopener noreferrer" aria-label="${escape(item.title)} GitHub 仓库" title="GitHub">${githubIcon}</a>`
            : '';
          return `<li class="project-card">
            <div class="lab-card__head">
              <h3 class="lab-card__title">${escape(item.title)}</h3>
              ${item.period ? `<span class="lab-card__year">${escape(item.period)}</span>` : ''}
            </div>
            <p class="lab-card__desc">${escape(item.description)}</p>
            <div class="lab-card__foot">
              ${tags}
              ${repoBtn}
            </div>
          </li>`;
        }).join('\n')}</ul>`
      : '';

    const learningCards = showcase.learnings.length
      ? `<section class="page-block page-block--divider" id="learnings" aria-labelledby="learnings-heading">
          <h2 class="projects-subhead" id="learnings-heading">Learnings</h2>
          <ul class="card-grid card-grid--projects">${showcase.learnings.map(item => {
            const repoBtn = item.repo
              ? `<a class="icon-circle-btn" href="${escape(item.repo)}" target="_blank" rel="noopener noreferrer" aria-label="${escape(item.title)} GitHub 仓库" title="GitHub">${githubIcon}</a>`
              : '';
            return `<li class="project-card project-card--learning">
              <h3 class="lab-card__title">${escape(item.title)}</h3>
              <p class="lab-card__desc">${escape(item.description)}</p>
              <div class="lab-card__foot">${repoBtn}</div>
            </li>`;
          }).join('\n')}</ul>
        </section>`
      : '';

    const mdSection = mdEntries.length
      ? `<section class="page-block page-block--divider" id="projects-entries" aria-labelledby="projects-entries-heading">
          <h2 class="projects-subhead" id="projects-entries-heading">项目文档</h2>
          ${items(mdEntries, 'projects')}
        </section>`
      : '';

    return page(site, 'Projects', `<header class="page-intro">
      <p><a class="back-pill" href="/">Back</a></p>
      <h1 id="content-title">Projects</h1>
      <p>个人代表项目与课程工程实践。</p>
    </header>
    <section class="page-block" id="projects" aria-labelledby="projects-heading">
      <h2 class="sr-only" id="projects-heading">Projects</h2>
      ${projectCards || '<p class="prose">尚无已核准的公开内容。</p>'}
    </section>
    ${learningCards}
    ${mdSection}`, { category: 'projects', description: 'Nelx 的代表项目（Personal Agent Harness、SyncVault）与 UCB CS61B 课程实践。' });
  }
};
