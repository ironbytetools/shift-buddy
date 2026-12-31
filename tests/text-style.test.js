const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const src = path.join(__dirname, '..', 'src');
const files = ['index.html', 'dash.html', ...fs.readdirSync(path.join(src, 'js')).map(f => 'js/' + f)];
const read = f => fs.readFileSync(path.join(src, f), 'utf8');

const RETIRED = [
  [/\(Setup\)|in Setup\b/, 'Settings'],
  [/Done trailer/, 'Trailer done'],
  [/(first|next|pallet) sticker|Sticker #/i, 'Pallet #'],
  [/>Nose<|>Doors<|from the nose/, 'Front, Back'],
  [/Pre-use check/, 'Equipment check'],
  [/Shift checklists|>Checklists?<|checklist (items|starts?|and)|Reset checklist|Next: Checklist/, 'Shift checks'],
  [/Take inventory|>Save count</, 'Inventory count'],
  [/Laptop sync|Phone sync\b|>Unlink<|Linked to laptop/, 'Automatic sync, pairing'],
  [/[Yy]our average/, 'Average'],
  [/Pounds per pallet/, 'Lbs per pallet'],
  [/Pace soon|Need a few more minutes/, 'Not enough data yet'],
  [/Handoff Notes|Wallboard Link|OT Day|OT Night|Trailer Counter/, 'sentence case']
];

test('retired terms from docs/style-guide.md do not come back', () => {
  const found = [];
  for (const f of files) read(f).split('\n').forEach((l, i) => RETIRED.forEach(([re, use]) => { const m = l.match(re); if (m) found.push(f + ':' + (i + 1) + ' "' + m[0] + '" (use ' + use + ')'); }));
  assert.deepEqual(found, []);
});

test('red buttons are only for permanent delete', () => {
  const app = read('js/app.js') + read('index.html');
  const red = [...app.matchAll(/<button class="[^"]*btn-danger[^"]*"[^>]*/g)].map(m => m[0]);
  assert.equal(red.length, 1);
  assert.match(red[0], /data-del=/);
  const confirms = [...app.matchAll(/confirmBox\([^\n]*, true\)/g)].map(m => m[0]);
  assert.equal(confirms.length, 1);
  assert.match(confirms[0], /Delete/);
});

test('Save buttons carry no icon and messages never show raw errors', () => {
  const bad = [];
  for (const f of files) read(f).split('\n').forEach((l, i) => { if (/i-floppy-disk"(\) \+ "|\/><\/svg>)Save|toast\("[^"]*: " \+ e\.message/.test(l)) bad.push(f + ':' + (i + 1)); });
  assert.deepEqual(bad, []);
});
