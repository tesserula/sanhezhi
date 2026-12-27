// SPDX-License-Identifier: MPL-2.0
// Resolve old game links and the preferred site language before painting.
// Explicit English URLs are shareable, even in a Chinese browser.
(function(){
  'use strict';
  const key='shanhe.website.language';
  const english=document.documentElement.lang==='en';
  const historyPage=location.pathname.endsWith('history.html')||location.pathname.endsWith('history-en.html');
  const otherPage=historyPage?(english?'history.html':'history-en.html'):(english?'index.html':'en.html');
  function openGameBookmark(){
    let hash;
    try{hash=decodeURIComponent(location.hash)}catch{return false}
    if(historyPage||!/^#(?:[\u3400-\u9fff]|classic$|play$)/i.test(hash))return false;
    location.replace('play.html'+location.search+location.hash);
    return true;
  }
  if(openGameBookmark())return;
  addEventListener('hashchange',openGameBookmark);

  let preference;
  try{preference=localStorage.getItem(key)}catch{}
  function browserLanguage(){
    const languages=navigator.languages?.length?navigator.languages:[navigator.language];
    for(const tag of languages){
      if(/^(zh|cmn|yue)(-|$)/i.test(tag))return 'zh';
      if(/^en(-|$)/i.test(tag))return 'en';
    }
    return 'en';
  }
  const params=new URLSearchParams(location.search);
  const requested=params.get('lang');
  const language=['zh','en'].includes(requested)?requested:
    english?'en':preference||browserLanguage();
  if((language==='en')!==english){
    location.replace(otherPage+location.search+location.hash);
    return;
  }

  document.addEventListener('DOMContentLoaded',()=>{
    // Keep an explicit Chinese selection between public pages when browser
    // storage is blocked or the reader followed a shared language link.
    if(requested==='zh'){
      for(const a of document.querySelectorAll('a[href^="history.html"],a[href^="index.html"]')){
        const url=new URL(a.href);
        url.searchParams.set('lang','zh');
        a.href=url.href;
      }
    }
    const link=document.querySelector('a.language');
    if(!link)return;
    const target=english?'zh':'en';
    const next=new URL(link.href);
    params.delete('lang');
    next.search=params.toString();
    // A direct link must work in a new tab and with localStorage disabled.
    next.searchParams.set('lang',target);
    function keepPlace(){
      next.hash=location.hash;
      link.href=next.href;
    }
    keepPlace();
    addEventListener('hashchange',keepPlace);
    // The guide tabs use replaceState to avoid scrolling past the controls.
    link.addEventListener('pointerdown',keepPlace);
    link.addEventListener('click',()=>{
      try{
        localStorage.setItem(key,target);
        next.searchParams.delete('lang');
      }catch{}
      keepPlace();
    });
  });
})();
