// SPDX-License-Identifier: MPL-2.0
'use strict';

// The Pages site runs directly from a project subdirectory. Keep URLs
// relative and include only resources used by the browser and their notices.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {execFileSync} = require('node:child_process');
const {root, read, entry, notices, images, audio, meshes, field, atlas, stylesheet} = require('./site.cjs');
const dist = path.join(root, 'dist');

function build(out = dist) {
  const game = entry();
  const pages = ['index.html', 'en.html', 'history.html', 'history-en.html'];
  const files = new Set([
    ...pages, 'sitemap.xml', 'llms.txt', 'assets/site/cover.jpg',
    ...notices, field, atlas, ...Object.values(images), ...Object.values(audio), ...meshes.map(name => 'assets/' + name + '.bin'),
    'data/terrain.bin', 'data/detail.bin', 'data/eurasia.bin', 'docs/城邑图录.html', 'docs/江河湖海对照.html'
  ]);
  // Include the pages' static media, including the portrait <picture> source.
  // The offline game keeps its own asset list and never embeds the website.
  for (const html of [game, ...pages.map(read)]) {
    // Full-size screenshots live on the gallery links, not the thumbnail images.
    for (const [,file] of html.matchAll(/<a\b[^>]*?\bhref="(assets\/site\/[^"]+\.webp)"/g)) files.add(file);
    for (const [,file] of html.matchAll(/<(?:script|link|img|source|video|audio)\b[^>]*?\b(?:src|srcset|href)="([^"]+)"/g)) {
      if (file.startsWith('https://')) continue; // canonical link
      files.add(file);
      if (file.endsWith('.css')) stylesheet(file, asset => {
        files.add(asset);
        return asset;
      });
    }
  }
  for (const file of files) {
    if ((file !== 'LICENSE' && !/^(?:[\w-]+\/)*[\w\u4e00-\u9fff-]+(?:\.\w+)+$/.test(file)) ||
        !fs.lstatSync(path.join(root, file)).isFile()) throw Error('无效的站点资源 ' + file);
  }
  if (fs.existsSync(out) && fs.readdirSync(out).length && !fs.existsSync(path.join(out,'.nojekyll'))) {
    throw Error('输出目录已有其他文件，请先检查 ' + out);
  }
  fs.rmSync(out, {recursive:true, force:true});
  fs.mkdirSync(out, {recursive:true});
  fs.writeFileSync(path.join(out, '.nojekyll'), '');
  fs.writeFileSync(path.join(out, 'play.html'), game);
  for (const file of files) {
    const to = path.join(out, file);
    fs.mkdirSync(path.dirname(to), {recursive:true});
    fs.copyFileSync(path.join(root, file), to);
  }
  return ['.nojekyll', 'play.html', ...files];
}

// Use a temporary index so the current branch, staged changes and source
// history stay separate from the published site. Never force-push.
function publish(files) {
  const git = (...args) => execFileSync('git', args, {cwd:root, encoding:'utf8'}).trim();
  const ref = 'refs/heads/gh-pages';
  const previous = git('ls-remote', '--heads', 'origin', ref).split(/\s/)[0];
  if (previous) git('fetch', '--no-tags', '--no-write-fetch-head', 'origin', ref);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'shanhe-pages-'));
  try {
    const env = {...process.env, GIT_DIR:git('rev-parse', '--absolute-git-dir'),
      GIT_WORK_TREE:dist, GIT_INDEX_FILE:path.join(tmp,'index')};
    const stage = (...args) => execFileSync('git', args, {cwd:dist, env, encoding:'utf8'}).trim();
    stage('add', '-f', '--', ...files);
    const tree = stage('write-tree');
    if (previous && git('rev-parse', previous + '^{tree}') === tree) {
      console.log('gh-pages 内容没有变化，已跳过推送。');
      return;
    }
    const commit = git('commit-tree', tree, ...(previous ? ['-p', previous] : []),
      '-m', '发布《山河志》 ' + git('rev-parse', '--short', 'HEAD'));
    git('push', 'origin', commit + ':' + ref);
    console.log('已推送到 origin/gh-pages', commit);
  } finally {
    fs.rmSync(tmp, {recursive:true, force:true});
  }
}

if (require.main === module) {
  const files = build();
  console.log('已生成 dist/，共 ' + files.length + ' 个文件。');
  if (process.argv.includes('--publish')) publish(files);
}
module.exports = {build};
