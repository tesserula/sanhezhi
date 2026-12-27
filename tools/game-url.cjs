// SPDX-License-Identifier: MPL-2.0

'use strict';
// GAME_URL may point to a project directory, its old entry, or an offline build.
const url=new URL(process.env.GAME_URL||'http://127.0.0.1:4173/');
url.hash='';
if(!/\.html?$/i.test(url.pathname))url.pathname=url.pathname.replace(/\/?$/,'/');
url.pathname=url.pathname.replace(/\/(?:index\.html)?$/,'/play.html');
module.exports={gameURL:url.href,siteURL:new URL('./',url).href};
