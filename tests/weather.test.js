// SPDX-License-Identifier: MPL-2.0
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const Han=require('../src/game.js');
const world=require('../src/world/geography.js');
const weather=require('../src/world/weather.js');
const geo=world.create(),field=weather.create(geo),start=weather.time(Han.create());
const place=name=>geo.towns.find(t=>t.name===name);

test('九个剧本与旧存档共用战役历，月末和年末的天气连续推进',()=>{
  for(const era of [...Han.scenarios,Han.scenario(0)]){
    const day=(13-era.month)*30-1;
    const before=weather.time({scenarioId:era.id,campaignDay:day,hour:23});
    const after=weather.time({scenarioId:era.id,campaignDay:day+1,hour:0});
    assert.equal(after,((era.year??era.id)+1)*360*24);
    assert.equal(after-before,1);
  }
  assert.equal(start,((219*360+60)*24)+8);
});

test('每座城的预报与实况一致，跳时、换视角、重载或改变查询顺序不会改变天气',()=>{
  const saved=Han.create(),copy=JSON.stringify(saved);
  const values=geo.towns.map(t=>field.town(t,start+24));
  const other=weather.create(geo);
  geo.configure(geo.towns[0].x,geo.towns[0].z,3300);
  for(const t of [...geo.towns].reverse()){
    for(const delta of [0,3,6,12,36])field.town(t,start+delta);
    const when=weather.time({...saved,campaignDay:1,speed:8,fraction:.62});
    const now=other.town(t,when);
    assert.deepEqual(now,values[t.id]);
    assert.deepEqual(now,field.town(t,start+24));
    for(const key of ['wind','temperature','degrees','windX','windZ'])assert.ok(Number.isFinite(now[key]));
    for(const key of ['cloud','rain','snow','fog','dust','frost'])assert.ok(now[key]>=0&&now[key]<=1,key);
    assert.ok(Math.abs(now.wet-now.snow-now.rain)<1e-10);
  }
  assert.equal(JSON.stringify(saved),copy);
});

test('天气场跨经纬和网格边界连续，山顶和河谷能出现不同降水',()=>{
  const h=start+8;
  for(const i of [-130,-1,0,27,79]){
    const x=i*weather.step,z=weather.step*7.5;
    const a=field.sample(x-.001,z,h,0),b=field.sample(x+.001,z,h,0);
    for(const k of ['cloud','wet','temperature','windX','windZ','haze']){
      assert.ok(Math.abs(a[k]-b[k])<.001,k);
      assert.ok(Math.abs(a[k]-(field.node(i,7,h)[k]+field.node(i,8,h)[k])*.5)<.001,k);
    }
  }
  const rain=geo.towns.find(t=>field.town(t,start).rain>.72&&field.town(t,start).degrees>=5);
  const valley=field.sample(rain.x,rain.z,start,0),summit=field.sample(rain.x,rain.z,start,5500);
  assert.equal(valley.kind,'shower');assert.equal(summit.kind,'blizzard');
  assert.equal(valley.wet,summit.wet);
  assert.ok(valley.degrees-summit.degrees>=31);
});

test('四季可见区域差异，季风区夏雨、北方冬雪和西部风沙各有分布',()=>{
  function season(name,day){
    const t=place(name);
    let rain=0,snow=0,dust=0,temperature=0,windZ=0;
    for(let i=0;i<90*24;i+=6){
      const w=field.town(t,start+day*24+i);
      rain+=+(w.rain>.1);snow+=+(w.snow>.1);
      dust+=+(w.kind==='dust');temperature+=w.degrees;windZ+=w.windZ;
    }
    return {rain,snow,dust,temperature:temperature/360,windZ:windZ/360};
  }
  const northeast=season('襄平',270),south=season('交趾',270),west=season('敦煌',90);
  const coast=season('会稽',90),india=season('华氏城',90),desert=season('泰西封',90);
  assert.ok(northeast.snow>30&&northeast.temperature<2);
  assert.ok(south.snow===0&&south.temperature>14);
  assert.ok(west.dust>10&&west.rain<coast.rain*.2);
  assert.ok(india.rain>season('华氏城',270).rain*2);
  assert.ok(desert.dust>10&&desert.temperature>coast.temperature);
  assert.equal(coast.dust,0);
  for(const town of ['华氏城','会稽']){
    assert.ok(season(town,90).windZ<-.15&&season(town,270).windZ>0,town+'季风');
  }
  const weatherNow=new Set(geo.towns.map(t=>field.town(t,start).kind));
  for(const name of ['clear','rain','shower','snow','fog','dust'])assert.ok(weatherNow.has(name),name);
});

test('相邻小时有演化，风向以风的来向命名',()=>{
  const seen=new Set(),p=place('江陵');
  for(let h=0;h<36;h++)seen.add(field.town(p,start+h).kind);
  assert.ok(seen.size>1);
  const at=(windX,windZ)=>weather.describe({windX,windZ,cloud:0,wet:0,temperature:12,haze:0});
  assert.equal(at(0,0).direction,'无风');
  assert.equal(at(1,0).direction,'西风');
  assert.equal(at(0,1).direction,'北风');
  assert.equal(at(-.5,-.5).direction,'东南风');
});
