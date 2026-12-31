// SPDX-License-Identifier: MPL-2.0
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {gameURL}=require('../tools/game-url.cjs');
const G=require('../src/game.js');

async function check(page,flat){
  const errors=[];
  page.on('pageerror',e=>errors.push(e.stack));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))});
  if(!flat)await page.addInitScript(()=>{
    window.armyDraws=0;
    const gl=WebGL2RenderingContext.prototype,draw=gl.drawElementsInstanced;
    gl.drawElementsInstanced=function(...args){
      if(this.canvas.closest?.('#battlefield'))window.armyDraws++;
      return draw.apply(this,args);
    };
  });
  const trial=new URL(gameURL);trial.searchParams.set('duel','1');trial.hash='演武';
  await page.goto(trial.href);
  const root=page.locator('#battlefield:visible:not([inert])'),view=root.locator('.battle-duel');
  const stage=name=>root.locator('.battle-duel[data-phase='+name+']').waitFor();
  const btn=id=>view.locator('[data-duel='+id+']'),move=i=>view.locator('[data-move="'+i+'"]');
  const key=k=>page.keyboard.press(k),sheet=view.locator('.duel-roster');
  const picker=id=>sheet.locator('[data-picker='+id+']');
  const seat=s=>sheet.locator('[data-seat='+s+']');
  const search=sheet.getByRole('searchbox');
  const names=()=>view.locator('.duel-name b').allTextContents();
  const score=()=>view.locator('.duel-name strong').allTextContents();
  const scrub=t=>view.locator('.replay-ruler input').evaluate((el,t)=>{
    el.valueAsNumber=t;el.dispatchEvent(new Event('input'));
  },t);
  async function fit(width,height){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    const issues=await view.evaluate(v=>{
      const dialog=v.querySelector('dialog[open]'),region=dialog||v;
      const errors=[];
      for(const el of region.querySelectorAll('button:not([data-candidate]),input,select,.duel-round,.duel-name,.roster-list')){
        if(!el.offsetWidth)continue;
        const a=el.getBoundingClientRect();
        if(a.left<-.1||a.top<-.1||a.right>innerWidth+.1||a.bottom>innerHeight+.1)
          errors.push(el.textContent.slice(0,30));
        if(el.scrollWidth>el.clientWidth+2)errors.push('过宽 '+el.textContent.trim());
      }
      return errors;
    });
    assert.deepEqual(issues,[],width+'×'+height+' '+issues.join(', '));
  }
  await stage('offer');const entry=await names();
  await key('t');await stage('replay');
  const forms=view.locator('.training-forms button');
  assert.equal(await forms.count(),7);
  assert.equal(await forms.last().getAttribute('aria-pressed'),'true');
  assert.equal(await btn('Study').isVisible(),false);
  if(trial.protocol!=='file:'){
    assert.equal(new URL(page.url()).searchParams.get('train'),'skill');
    await page.reload();await stage('replay');
  }
  await key('4');await scrub(1490);
  const first=await score();
  assert.ok(await view.locator('.replay-reply').isVisible());
  const time=()=>view.locator('.replay-ruler input').inputValue();
  await key('[');assert.equal(await time(),'1430');
  await key(']');assert.equal(await time(),'1714');
  assert.match(await view.locator('.replay-note').innerText(),/反刺/);
  await btn('Later').tap();assert.equal(await time(),'2010');
  await btn('Earlier').tap();assert.equal(await time(),'1714');
  assert.deepEqual(await score(),first);
  await scrub(2050);
  assert.equal((await score())[0],first[0]);
  assert.equal(parseInt(first[1].slice(3))-parseInt((await score())[1].slice(3)),6);
  await scrub(1490);assert.deepEqual(await score(),first);
  await forms.nth(2).tap();
  assert.ok(await view.locator('.replay-reply').isHidden());
  await scrub(1430);assert.equal(await btn('Later').innerText(),'收势');
  await key('[');assert.equal(await time(),'1090');
  assert.match(await view.locator('.replay-note').innerText(),/金区中心 1\.09 秒/);
  for(const [w,h] of [[320,568],[568,320],[390,844],[1366,768]])await fit(w,h);
  await key('7');await scrub(370);
  if(!flat){
    // Scrubbing freezes the clock, but the camera still accepts input.
    await key('h');
    const still=async()=>{
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
      return page.screenshot();
    };
    const initial=await still();
    await page.mouse.move(450,360);await page.mouse.down();
    await page.mouse.move(636,314,{steps:5});await page.mouse.up();
    const tilted=await still();
    assert.ok(!initial.equals(tilted),'暂停后可拖动转镜');
    assert.ok(await view.evaluate(el=>el.classList.contains('duel-clean')),'净屏拖动不会唤回操作栏');
    await key('Equal');assert.ok(!tilted.equals(await still()),'可用键盘拉近镜头');
    await key('Home');assert.ok(initial.equals(await still()),'复位精确还原当前帧');
    assert.equal(await view.locator('.replay-ruler input').inputValue(),'370');
    await key('h');
  }
  await btn('Rate').tap();if(!flat)await key('v');
  await key('Enter');await stage('clash');
  await key('Space');assert.match(await btn('Pause').innerText(),/继续/);
  assert.ok(await btn('Focus').isDisabled());await key('Space');
  await page.waitForFunction(()=>!!document.querySelector('.battle-duel.on-beat'),null,{polling:'raf'});
  await key('f');
  await stage('replay');
  assert.match(await view.locator('.replay-note').innerText(),/发力成功|精准/);
  assert.match(await btn('Rate').innerText(),/1×/);
  if(!flat)assert.match(await btn('Angle').innerText(),/全景/);
  assert.ok(Number(await forms.last().getAttribute('data-best'))>0);
  await btn('Try').tap();await stage('clash');await key('f');
  await stage('replay');
  assert.match(await view.locator('.replay-note').innerText(),/失时.*早/);
  assert.ok(Number(await forms.last().getAttribute('data-best'))>0);
  await key('Escape');await stage('offer');
  assert.ok(!new URL(page.url()).searchParams.has('train'));
  assert.deepEqual(await names(),entry);assert.deepEqual(await score(),['战意 100','战意 100']);
  await fit(320,568);
  await key('g');await sheet.waitFor();
  assert.equal(await sheet.locator('[data-candidate]').count(),G.officers.length);
  assert.equal(await sheet.locator('[data-match]').count(),4);
  await search.fill('迦毕试守将');await search.press('Enter');
  await fit(320,568);
  assert.ok(await seat('a').locator('b').evaluate(el=>el.textContent==='迦毕试守将'&&el.scrollWidth<=el.clientWidth));
  await sheet.locator('[data-match="0"]').tap();
  for(const [w,h] of [[390,844],[320,568],[844,390],[568,320],[1280,800]])await fit(w,h);
  await key('Escape');await sheet.waitFor({state:'hidden'});
  assert.deepEqual(await names(),entry);
  await btn('Roster').tap();
  await search.fill('蛇矛');assert.equal(await sheet.locator('[data-candidate]').count(),1);
  await search.fill('回马枪');assert.match(await sheet.locator('.roster-list').innerText(),/赵云/);
  assert.doesNotMatch(await sheet.locator('.roster-list').innerText(),/夏侯惇|孙坚/);
  for(const [art,general] of [['回马刀','夏侯惇'],['回马戟','孙坚'],['拖斧','徐晃']]){
    await search.fill(art);
    assert.ok((await sheet.locator('.roster-list').innerText()).includes(general));
  }
  await search.fill('没有这个人');assert.equal(await sheet.locator('[data-candidate]').count(),0);
  await search.fill('张郃');assert.ok(await sheet.locator('[data-candidate]').isDisabled());
  await search.fill('赵云');await search.press('Enter');assert.match(await seat('a').innerText(),/赵云/);
  await picker('swap').tap();
  assert.match(await seat('a').innerText(),/巧变/);
  await sheet.getByLabel('演武难度').selectOption('2');await picker('apply').tap();
  await stage('offer');assert.deepEqual(await names(),['张郃','赵云']);
  assert.ok(await view.evaluate(el=>document.activeElement===el),'换将后回车应能直接出阵');
  const link=new URL(page.url());
  if(link.protocol!=='file:'){
    assert.equal(link.searchParams.get('hero'),'张郃');
    assert.equal(link.searchParams.get('foe'),'赵云');
    assert.equal(link.searchParams.get('level'),'2');
    await key('Enter');await stage('ready');
    await page.reload();await stage('offer');assert.deepEqual(await names(),['张郃','赵云']);
  }
  await key('Enter');await stage('ready');assert.ok(await btn('Arm').isDisabled());
  await key('1');await stage('clash');await key('f');
  await view.locator('.duel-beat').getByText('出手过早').waitFor();
  await stage('ready');assert.ok(await move(0).isDisabled());
  await key('r');assert.ok(await move(0).isEnabled());assert.match(await move(0).innerText(),/免耗气/);
  await btn('Arm').tap();assert.ok(await move(0).isDisabled());
  await btn('Arm').tap();await move(0).tap();await stage('clash');
  await page.waitForFunction(()=>!!document.querySelector('.battle-duel.on-beat'),null,{polling:'raf'});
  await key('f');await stage('ready');
  assert.ok(await btn('Arm').isDisabled());assert.match(await btn('Arm').innerText(),/已用/);
  await key('Escape');await btn('Yield').tap();await stage('verdict');
  const final=await score();
  await fit(320,568);
  if(await btn('Highlight').isVisible()){
    const label=await btn('Highlight').innerText();await btn('Highlight').tap();await stage('replay');
    assert.ok(label.includes('第'+await view.locator('.replay-rounds [aria-pressed=true]').innerText()+'合'));
    await key('Escape');await stage('verdict');
  }
  await btn('Replay').tap();await stage('replay');
  await key('2');await key('Space');
  assert.match(await btn('Play').innerText(),/继续/);
  await btn('Rate').click();assert.match(await btn('Rate').innerText(),/1×/);
  await btn('Rate').click();assert.match(await btn('Rate').innerText(),/0.25×/);
  assert.equal(await btn('Angle').isVisible(),!flat);
  if(!flat)await key('v');
  for(const [w,h] of [[320,568],[568,320],[844,390],[390,844],[1280,800]])await fit(w,h);
  await scrub(1520);
  assert.deepEqual(await score(),final);
  assert.match(await btn('Arm').innerText(),/巧变/);
  const study=view.locator('.duel-study'),art=study.locator('[data-tech]');
  await btn('Study').tap();await study.waitFor();
  assert.match(await study.innerText(),/第二合 · 拆招/);
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('.duel-study')).opacity==='1',null,{timeout:3000});
  assert.equal(await art.getAttribute('aria-pressed'),'true');
  await art.tap();assert.match(await study.locator('tbody tr').first().innerText(),/气力不足/);
  assert.ok(await study.locator('[data-take="0"]').isDisabled());
  await art.tap();await study.locator('[data-effort="2"]').tap();
  assert.doesNotMatch(await study.locator('tbody tr').first().innerText(),/气力不足/);
  for(const [w,h] of [[320,568],[568,320],[1280,800]])await fit(w,h);
  const take=study.getByRole('button',{name:'试演架枪'});
  await take.tap();await view.locator('.duel-round b').getByText('试演 · 二').waitFor();
  await scrub(2140);
  assert.ok(await btn('Study').isHidden());
  assert.equal(await view.locator('.replay-rounds button:visible').count(),1);
  assert.match(await view.locator('[data-stage=replay] .duel-pair b').first().innerText(),/架枪/);
  for(const [w,h] of [[320,568],[568,320],[1280,800]])await fit(w,h);
  await key('1');
  assert.equal(await view.locator('.replay-ruler input').inputValue(),'2140');
  await key(',');assert.equal(await view.locator('.replay-ruler input').inputValue(),'2107');
  await key('.');assert.equal(await view.locator('.replay-ruler input').inputValue(),'2140');
  await btn('Stop').tap();await study.waitFor();
  assert.equal(await art.getAttribute('aria-pressed'),'true');
  assert.equal(await study.locator('[data-effort="2"]').getAttribute('aria-pressed'),'true');
  await key('Escape');await study.waitFor({state:'hidden'});
  assert.equal(await view.locator('.replay-ruler input').inputValue(),'1520');
  assert.deepEqual(await score(),final);
  await key('h');assert.ok(await btn('Play').isHidden());
  await page.waitForTimeout(250);const a=await page.screenshot();
  const still=await page.evaluate(()=>window.armyDraws);
  await page.waitForTimeout(230);assert.ok(a.equals(await page.screenshot()),'暂停时保持同一帧');
  if(!flat){
    assert.ok(still>0);
    assert.equal(await page.evaluate(()=>window.armyDraws),still,'暂停不重复提交军阵');
    await key('v');
    await page.waitForFunction(n=>window.armyDraws>n,still);
    assert.ok(!a.equals(await page.screenshot()),'暂停时可以切换观察角度');
  }
  await page.touchscreen.tap(300,300);assert.ok(await btn('Play').isVisible());
  await key('ArrowLeft');await scrub(0);assert.deepEqual(await score(),['战意 100','战意 100']);
  await key('c');await study.waitFor();assert.ok(await art.isDisabled());
  await key('c');await study.waitFor({state:'hidden'});
  await key('2');await scrub(2770);await key('Space');
  await btn('Play').getByText('重播').waitFor();await key('Space');
  assert.equal(await view.locator('.replay-rounds [aria-pressed=true]').innerText(),'一');
  await btn('Stop').tap();await stage('verdict');assert.deepEqual(await score(),final);
  await btn('Rematch').tap();await stage('ready');assert.deepEqual(await names(),['张郃','赵云']);
  assert.deepEqual(await score(),['战意 100','战意 100']);
  await key('Escape');await btn('Yield').tap();await stage('verdict');
  assert.ok(await btn('Replay').isHidden());await key('g');await sheet.waitFor();
  assert.equal(await sheet.getByLabel('演武难度').inputValue(),'2');
  await picker('cancel').click();await stage('verdict');
  await btn('Leave').tap();
  const roster=root.locator('.battle-roster');
  await roster.selectOption(String(G.officers.find(o=>o.name==='诸葛亮').id));
  assert.equal(await root.count(),1,'换将后不重新遮住战场，战术图也能立刻按 J 邀战');
  await key('j');await stage('offer');await key('t');await stage('replay');
  assert.deepEqual(await names(),['诸葛亮','赵云']);
  if(trial.protocol!=='file:'){
    const practice=new URL(page.url()).searchParams;
    assert.deepEqual(['hero','foe','level','train'].map(k=>practice.get(k)),['诸葛亮','赵云','2','skill']);
    await page.reload();await stage('replay');
    assert.deepEqual(await names(),['诸葛亮','赵云']);
  }
  await key('Escape');await stage('offer');
  await key('g');await sheet.waitFor();
  await search.fill('夏侯惇');await search.press('Enter');await picker('apply').click();
  await stage('offer');assert.deepEqual(await names(),['夏侯惇','赵云']);
  assert.match(await btn('Arm').innerText(),/回马刀/);
  await key('t');await stage('replay');await key('7');await scrub(1714);
  assert.match(await forms.last().innerText(),/回马刀/);
  assert.match(await view.locator('.replay-note').innerText(),/回斩.*夏侯惇/);
  await scrub(2010);
  assert.equal(await view.locator('[data-stage=replay] .duel-pair b').first().innerText(),'回马刀');
  assert.equal(await page.evaluate(()=>localStorage.getItem('shanhe.chengdu.1')),null);
  assert.deepEqual(errors,[]);
  console.log((flat?'战术图':'三维战场')+'练招、反刺、亲试、点将、换边、巧变、难度链接、慢放、逐帧、拆招试演、净屏、认负与再次演武通过。');
}
(async()=>{
  const flat=process.argv.includes('--flat');
  const browser=await chromium.launch({channel:'chrome',headless:true,args:flat?['--disable-webgl']:[]});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true});
    page.setDefaultTimeout(20000);await check(page,flat);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
