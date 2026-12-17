
'use strict';
// Resolve assets relative to the game, so the build can be invoked from any
// directory. The result also works in a file: origin without fetch or modules.
const fs = require('node:fs');
const path = require('node:path');
const load = file => fs.readFileSync(path.join(__dirname,file));
const read = file => load(file).toString('utf8');
const mime = {'.svg':'image/svg+xml','.woff2':'font/woff2','.webp':'image/webp','.png':'image/png'};
function uri(file) {
  const type=mime[path.extname(file)];
  if(!type)throw new Error('请给资源指定文件类型 '+file);
  return `data:${type};base64,${load(file).toString('base64')}`;
}
const textures=['meadow','stone','cliff','twig','pine','roof','cumulus','horizon','rock_06','grass_path_2','aerial_ground_rock','rough_wood'];
const assets=Object.fromEntries(textures.map(k=>[k,uri(`assets/${k}.webp`)]));
for(const key of ['slope','biome'])assets[key]=uri(`data/${key}.webp`);
const relief=load('data/terrain.bin').toString('base64');
const detail=load('data/detail.bin').toString('base64');
const inlineScript=src=>`<script>${src.replace(/<\/script/gi,'<\\/script')}</script>`;
const html=read('index.html')
  .replace(/<script id="source-entry">[\s\S]*?<\/script>/,'')
  .replace(/<link rel="preload"[^>]+>/g,'')
  .replace('assets/seal.svg',()=>uri('assets/seal.svg'))
  .replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,file)=>{
    const css=read(file).replace(/url\(['"]?(assets\/[^)'"]+)['"]?\)/g,(_,url)=>`url(${uri(url)})`);
    return `<style>${css}</style>`;
  })
  .replace(/<script src="([^"]+)"><\/script>/g,(_,file)=>{
    const pre=file==='game.js'?`window.HanRelief="${relief}";window.HanDetail="${detail}";window.HanAssets=${JSON.stringify(assets)};\n`:'';
    return inlineScript(pre+read(file));
  })
  .replace('</body>',()=>`<template id="licenses">${read('assets/OFL.txt')}\n${read('vendor/THREE-LICENSE.txt')}\n${read('data/NOTICE.txt')}</template></body>`);
if(/<(?:link|script) [^>]*(?:href|src)="(?!data:)/i.test(html)||!html.includes('window.HanAssets='))throw new Error('有资源未打包');
fs.writeFileSync(path.join(__dirname,'山河志.html'),html);
console.log(`山河志.html 已更新，${(Buffer.byteLength(html)/1048576).toFixed(2)} MiB`);

