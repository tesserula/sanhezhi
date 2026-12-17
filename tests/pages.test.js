'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {build} = require('../tools/pages.cjs');

test('Pages 站点支持项目子路径，只包含浏览器资源、图录和许可文件', t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'shanhe-site-'));
  t.after(() => fs.rmSync(tmp, {recursive:true, force:true}));
  const out = path.join(tmp, 'sanhezhi');
  const files = build(out);
  for (const name of ['.nojekyll', 'data/terrain.bin', 'data/detail.bin', 'docs/城邑图录.html',
    'assets/OFL.txt', 'vendor/THREE-LICENSE.txt', 'data/NOTICE.txt']) {
    assert.ok(files.includes(name), name);
  }
  const base = new URL('https://example.org/sanhezhi/');
  for (const file of files) {
    assert.ok(new URL(file, base).href.startsWith(base.href), file);
    assert.ok(fs.statSync(path.join(out, file)).isFile(), file);
    assert.doesNotMatch(file, /^(?:tools\/|tests\/|serve\.js|build\.js|山河志\.html)|\.mp4$/);
  }
  const html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /山河志\.html|source-entry/);
  for (const [,url] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    assert.ok(files.includes(url), url);
  }
  fs.writeFileSync(path.join(out, 'old.txt'), 'previous build');
  assert.deepEqual(build(out), files);
  assert.ok(!fs.existsSync(path.join(out, 'old.txt')));
  assert.throws(() => build(tmp), /输出目录已有其他文件/);
});
