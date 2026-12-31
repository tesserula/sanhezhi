// SPDX-License-Identifier: MPL-2.0
'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {build} = require('../tools/pages.cjs');

const domain = 'https://yorkiemakoto.github.io/sanhezhi/';
const canonicalURL = page => domain + (page === 'index.html' ? '' : page);
const schema = html => JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);

function checkHome(html, lang) {
  const english = lang === 'en';
  if (english) {
    assert.match(html, /<title>[^<]*Shanhe Zhi/);
    assert.match(html, /<main\b[\s\S]*Three Kingdoms/i);
    assert.match(html, /<details\b[\s\S]*Chinese/i);
  }
  const record = schema(html)['@graph'].find(item => item['@type'] === 'VideoGame');
  assert.equal(record['@id'], domain + '#game');
  assert.equal(record.potentialAction.target, domain + 'play.html');
  assert.equal(record.inLanguage, 'zh-CN'); // Only the website is bilingual.
  assert.equal([...html.matchAll(/<details\b[^>]*itemprop="mainEntity"/g)].length, english ? 6 : 5);
  assert.match(html, /class="[^"]*\bmodes\b[^"]*"/);
  assert.match(html, /class="[^"]*\bchronicle\b[^"]*"/);
  const labels = Array.from(html.matchAll(/<article\b[^>]*data-label="([^"]+)"/g), m => m[1]);
  assert.equal(labels.length, 6);
  assert.equal(new Set(labels).size, 6);
  const years = Array.from(html.matchAll(/<article\b[^>]*data-year="(\d+)"/g), m => Number(m[1]));
  assert.deepEqual(years, [184, 190, 194, 200, 208, 211, 215, 219, 222]);
  const history = english ? 'history-en.html' : 'history.html';
  for (const id of ['xu', 'xuanquan', 'hecang', 'weir']) {
    assert.ok(html.includes('href="' + history + '#' + id + '"'), history + '#' + id);
  }

  // The link opens the full image even without JavaScript. The initial gallery
  // uses its matching thumbnail, including the original battle.webp.
  const shots = html.match(/<a\b[^>]*class="shot"[^>]*>[\s\S]*?<\/a>/g) || [];
  assert.equal(shots.length, 24);
  const views = shots.map(shot => {
    const full = shot.match(/href="(assets\/site\/(?:views\/)?([\w-]+\.webp))"/);
    assert.ok(full, shot);
    assert.ok(shot.includes('src="assets/site/thumbs/' + full[2] + '"'), full[1]);
    return full[1];
  });
  assert.equal(new Set(views).size, 24);
  const guide = Array.from(html.matchAll(/<img\b[^>]*src="(assets\/site\/guide\/[\w-]+\.webp)"/g), m => m[1]);
  assert.equal(guide.length, 12);
  assert.equal(new Set(guide).size, 12);
  const maps = Array.from(html.matchAll(/<img\b[^>]*src="assets\/site\/maps\/(\d+)\.webp"/g), m => Number(m[1]));
  assert.deepEqual(maps, years);
  const bookmarks = shots.map(a => a.match(/data-place="(play\.html#[^"]+)"/)[1]);
  return {views, guide, maps, bookmarks};
}

test('Pages 站点支持项目子路径，只包含浏览器资源、图录和许可文件', t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'shanhe-site-'));
  t.after(() => fs.rmSync(tmp, {recursive:true, force:true}));
  const out = path.join(tmp, 'sanhezhi');
  const files = build(out);
  for (const name of ['.nojekyll', 'index.html', 'en.html', 'play.html', 'history.html', 'history-en.html', 'sitemap.xml', 'llms.txt',
    'src/styles/website.css', 'src/language.js', 'src/website.js', 'assets/site/cover.jpg', 'assets/site/rider.webp', 'assets/site/journey.mp4',
    'data/terrain.bin', 'data/detail.bin', 'data/eurasia.bin', 'src/world/framing.js',
    'src/world/raster.js', 'src/wasm.js', 'assets/atlas.wasm', 'docs/城邑图录.html', 'docs/江河湖海对照.html',
    'src/audio.js', 'src/styles/audio.css', 'assets/audio/realm.mp3', 'assets/audio/city.mp3',
    'assets/audio/scenic.mp3', 'assets/audio/battle.mp3', 'assets/audio/piece.mp3', 'assets/audio/build.mp3',
    'src/world/people/sound.js', 'assets/audio/market.mp3', 'assets/audio/street.mp3', 'assets/audio/crowd.mp3',
    'assets/audio/vendors.mp3', 'assets/audio/awning.mp3', 'assets/audio/quay.mp3', 'assets/audio/market-fx.mp3',
    'assets/audio/drums.mp3', 'assets/audio/volley.mp3', 'assets/audio/hooves.mp3', 'assets/audio/steel.mp3', 'assets/audio/gong.mp3',
    'assets/audio/duel-fx.mp3','src/battle/duel.js','src/battle/duel-ui.js','src/battle/duel-scene.js',
    'src/battle/duel-motion.js','src/battle/duel-replay.js','src/battle/duel-roster.js','src/battle/duel-study.js',
    'src/battle/duel-training.js',
    'src/styles/duel.css','src/styles/duel-roster.css',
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
    if (file !== 'assets/site/journey.mp4')
      assert.doesNotMatch(file, /^(?:tools\/|tests\/|serve\.js|build\.js|山河志\.html|raw\/)|\.(?:mp4|wav|dat)$/);
  }
  const read = name => fs.readFileSync(path.join(out, name), 'utf8');
  const game = read('play.html');
  assert.match(game, /src="src\/launch\.js"/);
  assert.doesNotMatch(game, /website\.(?:css|js)|src\/language\.js|assets\/site\/journey/);
  assert.match(fs.readFileSync(path.join(out, 'LICENSE'), 'utf8'), /^Mozilla Public License Version 2\.0/);
  assert.match(fs.readFileSync(path.join(out, 'NOTICE.txt'), 'utf8'), /github\.com\/yorkiemakoto\/sanhezhi/);
  const entries = read('sitemap.xml').matchAll(/<url>\s*<loc>([^<]+)<\/loc>([\s\S]*?)<\/url>/g);
  const sitemap = new Map(Array.from(entries, m => [m[1], m[2]]));
  const llms = read('llms.txt');
  const pairs = [['index.html', 'en.html'], ['history.html', 'history-en.html']];
  for (const [zh, en] of pairs) {
    for (const [page, lang, other] of [[zh, 'zh-CN', en], [en, 'en', zh]]) {
      const html = read(page), url = canonicalURL(page);
      assert.ok(html.includes('<html lang="' + lang + '"'), page);
      assert.match(html, /<script src="src\/language\.js"><\/script>/);
      assert.ok(html.includes('class="language" href="' + other + '"'), page);
      assert.match(html, /class="play" href="play.html"/);
      assert.doesNotMatch(html, /src="(?:vendor|data)\/|src="src\/(?:launch|main|game)\.js"/);
      for (const [locale, target] of [['zh-CN', zh], ['en', en], ['x-default', zh]]) {
        const alternate = 'rel="alternate" hreflang="' + locale + '" href="' + canonicalURL(target) + '"';
        assert.ok(html.includes('<link ' + alternate), page + ' ' + locale);
        assert.ok(sitemap.get(url)?.includes('<xhtml:link ' + alternate), url + ' ' + locale);
      }
    }
  }
  for (const page of [...pairs.flat(), 'play.html']) {
    const html = read(page), canonical = canonicalURL(page);
    assert.match(html, /SPDX-License-Identifier: MPL-2\.0/);
    assert.doesNotMatch(html, /山河志\.html|source-entry/);
    assert.ok(html.includes('rel="canonical" href="'+canonical+'"'),page);
    assert.ok(sitemap.has(canonical),canonical);
    assert.ok(llms.includes('](' + canonical + ')'),canonical);
    assert.match(html, /name="description" content="[^"]+"/);
    const cover=html.match(/property="og:image" content="([^"]+)"/)[1];
    assert.ok(cover.startsWith(domain)&&files.includes(cover.slice(domain.length)),cover);
    for (const [,href] of html.matchAll(/(?:href|src|srcset)="([^"]+)"/g)) {
      if (href.startsWith('https://')) continue;
      const link=new URL(href,new URL(page,base));
      assert.ok(link.href.startsWith(base.href),href);
      const url=decodeURIComponent(link.pathname.slice(base.pathname.length))||'index.html';
      assert.ok(files.includes(url),href);
      if (link.hash&&url!=='play.html') assert.ok(read(url).includes('id="'+link.hash.slice(1)+'"'),href);
      if(!url.endsWith('.css'))continue;
      for(const [,src] of read(url).matchAll(/url\(['"]?([^)'"]+)['"]?\)/g)){
        if(src.startsWith('data:')||src.startsWith('#'))continue;
        const asset=new URL(src,new URL(url,base));
        assert.ok(asset.href.startsWith(base.href),asset.href);
        assert.ok(files.includes(asset.href.slice(base.href.length)),asset.href);
      }
    }
  }
  assert.deepEqual(checkHome(read('index.html'), 'zh-CN'), checkHome(read('en.html'), 'en'));
  const notes = schema(read('history.html')), translation = schema(read('history-en.html'));
  assert.equal(notes.about['@id'], domain + '#game');
  assert.equal(translation.about['@id'], notes.about['@id']);
  assert.equal(translation.inLanguage, 'en');
  assert.deepEqual(translation.citation, notes.citation);
  assert.match(read('history-en.html'), /<h1[^>]*>Historical Notes<\/h1>/);
  fs.writeFileSync(path.join(out, 'old.txt'), 'previous build');
  assert.deepEqual(build(out), files);
  assert.ok(!fs.existsSync(path.join(out, 'old.txt')));
  assert.throws(() => build(tmp), /输出目录已有其他文件/);
});
