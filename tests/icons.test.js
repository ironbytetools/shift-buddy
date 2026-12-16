const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const src = path.join(__dirname, '..', 'src');
const sprite = fs.readFileSync(path.join(src, 'vendor/gridiron-1.0.1/icons.svg'), 'utf8');

test('every icon the app uses exists in the Gridiron 1.0.1 sprite', () => {
  const code = ['index.html', 'js/app.js'].map(f => fs.readFileSync(path.join(src, f), 'utf8')).join('\n');
  const used = new Set([...code.matchAll(/(?:icons\.svg#|icon\(")(i-[a-z-]+)/g)].map(m => m[1]));
  assert.ok(used.size > 10);
  const missing = [...used].filter(id => !sprite.includes('id="' + id + '"'));
  assert.deepEqual(missing, []);
});
