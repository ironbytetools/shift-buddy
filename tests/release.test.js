const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const src = path.join(__dirname, '..', 'src');

test('sw.js carries the same version as version.js, so every release changes sw.js bytes', () => {
  const page = fs.readFileSync(path.join(src, 'js/version.js'), 'utf8').match(/APP_VERSION = "([^"]+)"/)[1];
  const sw = fs.readFileSync(path.join(src, 'sw.js'), 'utf8').match(/var VERSION = "([^"]+)"/)[1];
  assert.equal(sw, page);
});

test('every file the service worker caches exists', () => {
  const sw = fs.readFileSync(path.join(src, 'sw.js'), 'utf8');
  const list = sw.slice(sw.indexOf('[') + 1, sw.indexOf(']')).match(/"([^"]+)"/g).map(s => s.slice(1, -1)).filter(f => f !== './');
  const missing = list.filter(f => !fs.existsSync(path.join(src, f)));
  assert.deepEqual(missing, []);
});

test('every script and stylesheet in index.html is cached by the service worker', () => {
  const html = fs.readFileSync(path.join(src, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(src, 'sw.js'), 'utf8');
  const refs = [...html.matchAll(/(?:src|href)="([^"#:]+\.(?:js|css|webmanifest|png))"/g)].map(m => m[1]);
  assert.ok(refs.length > 10);
  assert.deepEqual(refs.filter(r => !sw.includes('"' + r + '"')), []);
});

test('every script and stylesheet in dash.html is cached by the service worker', () => {
  const html = fs.readFileSync(path.join(src, 'dash.html'), 'utf8');
  const sw = fs.readFileSync(path.join(src, 'sw.js'), 'utf8');
  const refs = [...html.matchAll(/(?:src|href)="([^"#:]+\.(?:js|css|webmanifest|png))"/g)].map(m => m[1]);
  assert.ok(refs.length > 8);
  assert.deepEqual(refs.filter(r => !sw.includes('"' + r + '"')), []);
});
