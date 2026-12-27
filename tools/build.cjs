// SPDX-License-Identifier: MPL-2.0
'use strict';
// A single HTML file for file: origins, including the terrain and meshes.
const fs = require('node:fs');
const path = require('node:path');
const {deflateSync} = require('node:zlib');
const {root, load, read, entry, notices, images, audio, meshes, field, atlas, stylesheet} = require('./site.cjs');
const mime = {'.svg':'image/svg+xml', '.woff2':'font/woff2', '.webp':'image/webp', '.png':'image/png', '.mp3':'audio/mpeg'};
function uri(file) {
  const type = mime[path.extname(file)];
  if (!type) throw new Error('请给资源指定文件类型 ' + file);
  return `data:${type};base64,${load(file).toString('base64')}`;
}

const assets = Object.fromEntries(Object.entries(images).map(([name, file]) => [name, uri(file)]));
for (const [name, file] of Object.entries(audio)) assets['audio/' + name] = uri(file);
for (const name of meshes) {
  const bytes = deflateSync(load('assets/' + name + '.bin'), {level:9});
  assets[name] = 'data:application/deflate;base64,' + bytes.toString('base64');
}
const relief = load('data/terrain.bin').toString('base64');
const detail = load('data/detail.bin').toString('base64');
const eurasia = load('data/eurasia.bin').toString('base64');
const script = src => `<script>${src.replace(/<\/script/gi, '<\\/script')}</script>`;
// Long base64 literals otherwise reach the HTML parser as a single 110 MiB
// blocking script. Let it paint the cover and report chunks as they arrive.
function embedded() {
  const parts = ['window.HanAssets={};'];
  const add = (key, text) => {
    const size = 2 * 1024 * 1024;
    for (let i = 0; i < text.length; i += size) {
      parts.push(key + (i ? '+=' : '=') + JSON.stringify(text.slice(i, i + size)) + ';');
    }
  };
  add('window.HanField', load(field).toString('base64'));
  add('window.HanAtlasWasm', load(atlas).toString('base64'));
  add('window.HanRelief', relief);
  add('window.HanDetail', detail);
  add('window.HanEurasia', eurasia);
  for (const [key, data] of Object.entries(assets)) add('window.HanAssets[' + JSON.stringify(key) + ']', data);
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  let done = 0;
  return parts.map(part => {
    done += part.length;
    return script(part + 'HanLaunch.put("scripts",' + done + '/' + total + ');');
  }).join('\n');
}

const html = entry()
  .replace(/<link rel="(?:preload|canonical)"[^>]+>/g, '')
  .replace('assets/seal.svg', () => uri('assets/seal.svg'))
  .replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, file) =>
    `<style>${stylesheet(file, uri)}</style>`)
  .replace('</body>', () => `<template id="licenses">${notices.map(read).join('\n')}</template></body>`)
  .replace(/<script (?:defer )?src="([^"]+)"><\/script>/g, (_, file) => {
    const source = script(read(file));
    return file === 'src/launch.js' ? source + '\n' + embedded() : source;
  });
if (/<(?:link|script) [^>]*(?:href|src)="(?!data:)/i.test(html) || !html.includes('window.HanAssets=')) {
  throw new Error('有资源未打包');
}
fs.writeFileSync(path.join(root, '山河志.html'), html);
console.log(`山河志.html 已更新，${(Buffer.byteLength(html)/1048576).toFixed(2)} MiB`);
