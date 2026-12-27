// SPDX-License-Identifier: MPL-2.0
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
  for (const name of ['.nojekyll', 'data/terrain.bin', 'data/detail.bin', 'data/eurasia.bin', 'src/world/framing.js',
    'src/world/raster.js', 'src/wasm.js', 'assets/atlas.wasm', 'docs/城邑图录.html', 'docs/江河湖海对照.html',
    'src/audio.js', 'src/styles/audio.css', 'assets/audio/realm.mp3', 'assets/audio/city.mp3',
    'assets/audio/scenic.mp3', 'assets/audio/battle.mp3', 'assets/audio/piece.mp3', 'assets/audio/build.mp3',
    'assets/audio/drums.mp3', 'assets/audio/volley.mp3', 'assets/audio/hooves.mp3', 'assets/audio/steel.mp3', 'assets/audio/gong.mp3',
    'src/world/antiquities.js','src/world/render/antiquities.js','src/world/render/relay.js',
    'src/world/render/tuntian.js','src/world/render/dujiang.js','src/styles/antiquities.css','assets/antiquities.webp',
    'src/main.js', 'src/launch.js', 'src/styles/launch.css', 'src/game.js', 'src/campaign/simulation.js', 'src/city/roads.js', 'src/world/geography.js',
    'src/styles/base.css', 'src/styles/campaign.css', 'src/styles/battle.css',
    'src/city/governance.js', 'src/campaign/council.js', 'src/styles/council.css',
    'src/campaign/rivals.js', 'src/campaign/intelligence.js', 'src/styles/intelligence.css',
    'src/battle/camera.js', 'src/battle/actors.js', 'src/battle/engine.js', 'assets/field.wasm', 'src/battle/motion.js', 'src/battle/rig.js', 'src/battle/equipment.js', 'assets/battle_faces.webp', 'assets/battle_gear.webp',
    'src/battle/infantry.js','assets/battle_sentinel_mid_mesh.bin','assets/battle_sentinel_far_mesh.bin',
    'assets/battle_archer_far_mesh.bin',
    'assets/battle_sentinel_mesh.bin','assets/battle_sentinel.webp',
    'assets/battle_sentinel_n.webp','assets/battle_sentinel_mr.webp',
    'assets/battle_archer_mesh.bin','assets/battle_archer_mid_mesh.bin',
    'src/battle/horse.js','assets/battle_horse_mesh.bin','assets/battle_horse.webp','assets/battle_horse_n.webp','assets/battle_horse_mr.webp',
    'assets/battle_arms_mesh.bin','assets/battle_arms.webp','assets/battle_arms_n.webp','assets/battle_arms_mr.webp','assets/battle_arms_far.webp',
    'assets/battle_archer.webp','assets/battle_archer_n.webp','assets/battle_archer_mr.webp',
    'LICENSE', 'NOTICE.txt', 'assets/OFL.txt', 'assets/battle_units.webp', 'vendor/THREE-LICENSE.txt', 'data/NOTICE.txt']) {
    assert.ok(files.includes(name), name);
  }
  const base = new URL('https://example.org/sanhezhi/');
  assert.ok(WebAssembly.validate(fs.readFileSync(path.join(out,'assets/field.wasm'))));
  assert.ok(WebAssembly.validate(fs.readFileSync(path.join(out,'assets/atlas.wasm'))));
  assert.ok(!files.some(name=>name.includes('moonbit/')||name.includes('_build/')));
  assert.ok(!files.some(file=>file.includes('battle_infantry')||file.includes('infantry-motions')||file.startsWith('raw/')||/\.(?:zip|fbx)$/.test(file)));
  for (const file of files) {
    assert.ok(new URL(file, base).href.startsWith(base.href), file);
    assert.ok(fs.statSync(path.join(out, file)).isFile(), file);
    assert.doesNotMatch(file, /^(?:tools\/|tests\/|serve\.js|build\.js|山河志\.html|raw\/)|\.(?:mp4|wav|dat)$/);
  }
  const html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
  assert.match(html, /SPDX-License-Identifier: MPL-2\.0/);
  assert.match(fs.readFileSync(path.join(out, 'LICENSE'), 'utf8'), /^Mozilla Public License Version 2\.0/);
  assert.match(fs.readFileSync(path.join(out, 'NOTICE.txt'), 'utf8'), /github\.com\/yorkiemakoto\/sanhezhi/);
  assert.doesNotMatch(html, /山河志\.html|source-entry/);
  for (const [,url] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    assert.ok(files.includes(url), url);
    if(!url.endsWith('.css'))continue;
    const css=fs.readFileSync(path.join(out,url),'utf8');
    for(const [,src] of css.matchAll(/url\(['"]?([^)'"]+)['"]?\)/g)){
      if(src.startsWith('data:')||src.startsWith('#'))continue;
      const asset=new URL(src,new URL(url,base));
      assert.ok(asset.href.startsWith(base.href),asset.href);
      assert.ok(files.includes(asset.href.slice(base.href.length)),asset.href);
    }
  }
  fs.writeFileSync(path.join(out, 'old.txt'), 'previous build');
  assert.deepEqual(build(out), files);
  assert.ok(!fs.existsSync(path.join(out, 'old.txt')));
  assert.throws(() => build(tmp), /输出目录已有其他文件/);
});
