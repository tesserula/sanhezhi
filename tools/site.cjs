// SPDX-License-Identifier: MPL-2.0
'use strict';
// The offline file and Pages site share the same entry point and dynamic
// assets. Keep source paths relative to the project, even outside its cwd.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const load = file => fs.readFileSync(path.join(root, file));
const read = file => load(file).toString('utf8');
const entry = () => read('play.html').replace(/<script id="source-entry">[\s\S]*?<\/script>/, '');
const notices = ['NOTICE.txt', 'LICENSE', 'assets/OFL.txt', 'vendor/THREE-LICENSE.txt', 'data/NOTICE.txt'];
const field = 'assets/field.wasm';
const atlas = 'assets/atlas.wasm';
const audio = require('../src/audio.js').files;
const textures = require('./textures.json');
const townsfolk = require('../src/world/people/models.js');
const images = Object.fromEntries([
  ...[...textures, ...townsfolk.maps].map(name => [name, 'assets/' + name + '.webp']),
  ['slope', 'data/slope.webp'], ['biome', 'data/biome.webp']
]);
const meshes = [
  'battle_sentinel_mesh', 'battle_sentinel_mid_mesh', 'battle_sentinel_far_mesh',
  'battle_archer_mesh', 'battle_archer_mid_mesh', 'battle_archer_far_mesh',
  'battle_arms_mesh', 'battle_horse_mesh', townsfolk.key
];

// A stylesheet resolves url() from its own directory. Pages preserves
// that layout, while the offline build needs the corresponding data URI.
function stylesheet(file, resolve) {
  return read(file).replace(/url\(\s*(['"]?)([^)'"]+?)\1\s*\)/g, (match, quote, url) => {
    if (url.startsWith('data:') || url.startsWith('#')) return match;
    const asset = path.posix.join(path.posix.dirname(file), url);
    if (!asset.startsWith('assets/')) throw Error('无效的样式资源 ' + file + ' → ' + url);
    return 'url(' + resolve(asset) + ')';
  });
}
module.exports = {root, load, read, entry, notices, images, audio, meshes, field, atlas, stylesheet};
