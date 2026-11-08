'use strict';

// Post-process only the already validated public Eleventy output. The loader,
// Markdown policy, templates and HTTP build never use these transformations.
const fs = require('node:fs');
const path = require('node:path');
const ORIGIN = 'https://offline.invalid/';
const decodeAttribute = value => value.replace(/&(#x[0-9a-f]+|#\d+|amp|quot|apos|lt|gt);/gi, (all, entity) => {
  if (entity[0] === '#') return String.fromCodePoint(entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1)));
  return { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' }[entity.toLowerCase()];
});
const escapeAttribute = value => value.replace(/[&"'<>]/g, char => ({ '&': '&amp;', '"': '&quot;', "'": '&#39;', '<': '&lt;', '>': '&gt;' }[char]));

function inventory(base, prefix = '') {
  return fs.readdirSync(path.join(base, prefix), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap(item => {
    const name = prefix + item.name;
    if (item.isSymbolicLink()) throw new Error('Offline output cannot contain symlinks');
    return item.isDirectory() ? inventory(base, name + '/') : [name];
  });
}

function relativeURL(value, from, files, anchors, { resource = false, base = 'index.html' } = {}) {
  if (/[\s\u0000-\u001f\u007f\\]/.test(value) || value.startsWith('//')) throw new Error('Unsafe offline URL');
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) {
    if (!/^https?:\/\//i.test(value) || resource) throw new Error('Offline resources must be local files');
    return value; // External public navigation and placeholder feed origins stay external.
  }
  const fragmentOnly = value.startsWith('#');
  const url = new URL(value, ORIGIN + (fragmentOnly ? from : base));
  if (url.origin !== new URL(ORIGIN).origin) throw new Error('Unsafe offline origin');
  let target = decodeURIComponent(url.pathname).slice(1);
  if (!target || target.endsWith('/')) target += 'index.html';
  if (!files.has(target) && files.has(target + '/index.html')) target += '/index.html';
  if (!files.has(target)) throw new Error(`Missing offline target from ${from}: ${target}`);
  if (url.hash && target.endsWith('.html') && !anchors.get(target)?.has(decodeURIComponent(url.hash.slice(1)))) {
    throw new Error(`Missing offline anchor from ${from}: ${target}${url.hash}`);
  }
  // Fragment-only homepage navigation is also the input to the unchanged
  // scroll-spy script. It resolves against the current explicit HTML file.
  if (fragmentOnly) return value;
  const relative = path.posix.relative(path.posix.dirname(from), target).split('/').map(encodeURIComponent).join('/');
  return relative + url.search + url.hash;
}

function css(source, from, files, anchors, base = from) {
  if (/@import\b/i.test(source)) throw new Error('Offline CSS imports are unsupported');
  // Skip comments and ordinary CSS strings; rewrite only actual url() tokens.
  return source.replace(/\/\*[\s\S]*?\*\/|url\(\s*(?:"([^"\\]*)"|'([^'\\]*)'|([^\s)'"\\]*))\s*\)|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|url\(/gi, (token, double, single, bare) => {
    if (!/^url\(/i.test(token)) return token;
    const value = double ?? single ?? bare;
    if (value === undefined) throw new Error('Unsupported offline CSS URL syntax');
    const result = relativeURL(value, from, files, anchors, { resource: true, base });
    return result === value ? token : `url("${result}")`;
  });
}

function html(source, from, files, anchors) {
  let sceneCount = 0, baseCount = 0;
  const output = source.replace(/<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script\s*>|<style\b[^>]*>[\s\S]*?<\/style\s*>|<\/?[a-z][^>]*>/gi, token => {
    if (token.startsWith('<!--')) return token;
    if (/^<base\b/i.test(token)) {
      if (!/^<base href="\/"\s*\/?>$/i.test(token) || ++baseCount !== 1) throw new Error('Unexpected offline base element');
      return '';
    }
    const end = token.indexOf('>') + 1;
    let tag = token.slice(0, end);
    if (/\s(?:srcset|data|action)\s*=/i.test(tag)) throw new Error('Unsupported offline URL attribute');
    tag = tag.replace(/(\s)(href|src|poster|style)\s*=\s*("[^"]*"|'[^']*')/gi, (attribute, space, name, quoted) => {
      const value = decodeAttribute(quoted.slice(1, -1));
      const result = name.toLowerCase() === 'style' ? css(value, from, files, anchors, 'index.html')
        : relativeURL(value, from, files, anchors, { resource: name.toLowerCase() !== 'href' ||
          !(/^<a\b/i.test(tag) || (/^<link\b/i.test(tag) && /\brel="alternate"/i.test(tag))) });
      return result === value ? attribute : `${space}${name}="${escapeAttribute(result)}"`;
    });
    if (/^<script\b/i.test(token) && /\bid="scene-data"/.test(tag)) {
      sceneCount++;
      const closing = token.lastIndexOf('</');
      const scene = JSON.parse(token.slice(end, closing));
      if (!Array.isArray(scene.layers) || !scene.layers.length) throw new Error('Missing offline scene layers');
      for (const layer of scene.layers) layer.file = relativeURL(layer.file, from, files, anchors, { resource: true });
      return tag + JSON.stringify(scene, null, 2).replace(/</g, '\\u003c') + token.slice(closing);
    }
    if (/^<style\b/i.test(token)) {
      const closing = token.lastIndexOf('</');
      return tag + css(token.slice(end, closing), from, files, anchors, 'index.html') + token.slice(closing);
    }
    if (/^<script\b/i.test(token) && /\b(?:fetch\s*\(|XMLHttpRequest\b|importScripts\s*\()/i.test(token.slice(end))) {
      throw new Error('Offline scripts cannot request local data');
    }
    return tag + token.slice(end); // Executable script contents are never rewritten.
  });
  if (sceneCount !== 1 || baseCount !== 1) throw new Error('Offline HTML requires the expected base and inline scene');
  return output;
}

function convert(output) {
  const files = new Set(inventory(output));
  const anchors = new Map([...files].filter(file => file.endsWith('.html')).map(file => [file,
    new Set([...fs.readFileSync(path.join(output, file), 'utf8').matchAll(/\sid="([^"]+)"/g)].map(match => decodeAttribute(match[1]))),
  ]));
  for (const file of files) {
    const full = path.join(output, file);
    if (file.endsWith('.html')) fs.writeFileSync(full, html(fs.readFileSync(full, 'utf8'), file, files, anchors));
    else if (file.endsWith('.css')) fs.writeFileSync(full, css(fs.readFileSync(full, 'utf8'), file, files, anchors));
  }
}

module.exports = { convert, relativeURL, html, css };
