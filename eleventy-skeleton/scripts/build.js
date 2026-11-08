'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { ROOT, locations } = require('../lib/settings');

(async () => {
  let output;
  try {
    if (process.cwd() !== ROOT) throw new Error('Build must run in the repository root');
    const offline = process.argv.includes('--offline');
    if (process.argv.slice(2).some(arg => !['--demo', '--offline'].includes(arg))) throw new Error('Unknown build argument');
    if (offline || process.argv.includes('--demo')) process.env.DEMO_MODE = '1';
    const destination = locations().output;
    output = offline ? path.join(path.dirname(destination), 'offline-dist') : destination;
    fs.rmSync(output, { recursive: true, force: true });
    // Complete content validation before Eleventy can start asynchronous copies.
    // The loader caches this safe projection for the entire build.
    require('../lib/content').loadSite();
    const { default: Eleventy } = await import('@11ty/eleventy');
    const site = new Eleventy('src', path.relative(ROOT, output), {
      configPath: path.join(ROOT, '.eleventy.js'), quietMode: true,
    });
    await site.init();
    if (path.resolve(ROOT, site.outputDir) !== output) throw new Error('Eleventy output must match the isolated build destination');
    await site.write();
    if (offline) require('../lib/offline').convert(output);
  } catch (error) {
    if (output) {
      fs.rmSync(output, { recursive: true, force: true });
      // Also clean after any already-started asynchronous Eleventy I/O settles.
      process.once('exit', () => fs.rmSync(output, { recursive: true, force: true }));
    }
    console.error('Build failed:', error.originalError?.message || error.message);
    process.exitCode = 1;
  }
})();
