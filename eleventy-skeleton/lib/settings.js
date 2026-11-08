'use strict';

const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const TYPES = Object.freeze(['blog', 'notes', 'projects']);

function directory(target) {
  const stat = fs.lstatSync(target);
  if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error('Content directories must be real local directories');
}

// There is deliberately no arbitrary CONTENT_ROOT or OUTPUT_DIR override.
// Verification always writes inside its marked scratch directory, never dist/.
function locations() {
  const fixture = process.env.BUILDER_FIXTURE;
  if (fixture !== undefined) {
    if (process.env.VERIFICATION_MODE !== '1' || !/^[a-z0-9-]+$/.test(fixture)) {
      throw new Error('BUILDER_FIXTURE requires VERIFICATION_MODE=1 and a safe fixture name');
    }
    const scratch = path.join(ROOT, '.verification');
    const base = path.join(scratch, fixture);
    directory(scratch);
    directory(base);
    const marker = path.join(base, '.fixture');
    if (!fs.existsSync(marker) || fs.lstatSync(marker).isSymbolicLink() || fs.readFileSync(marker, 'utf8') !== 'ISOLATED TEST FIXTURE ONLY\n') {
      throw new Error('Missing isolated test fixture marker');
    }
    directory(path.join(base, 'content'));
    return { content: path.join(base, 'content'), output: path.join(base, 'dist') };
  }
  return { content: path.join(ROOT, 'content'), output: path.join(ROOT, 'dist') };
}

function settings() {
  const paths = locations();
  if (!['0', '1', undefined].includes(process.env.DEMO_MODE)) throw new Error('DEMO_MODE must be 0 or 1');
  return { ...paths, demo: process.env.DEMO_MODE === '1', siteURL: process.env.SITE_URL || 'https://example.invalid' };
}

module.exports = { ROOT, TYPES, locations, settings, directory };
