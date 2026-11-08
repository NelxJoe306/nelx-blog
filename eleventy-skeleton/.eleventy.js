'use strict';

const path = require('node:path');
const { ROOT, locations } = require('./lib/settings');

module.exports = function (config) {
  const output = locations().output;
  const destination = process.argv.includes('--offline') ? path.join(path.dirname(output), 'offline-dist') : output;
  config.addPassthroughCopy({ 'styles.css': 'styles.css' });
  config.addPassthroughCopy({ 'src/body.css': 'body.css' });
  config.addPassthroughCopy({ assets: 'assets' });
  return {
    dir: { input: 'src', output: path.relative(ROOT, destination), includes: '_includes', data: '_data' },
    templateFormats: ['11ty.js'],
  };
};
