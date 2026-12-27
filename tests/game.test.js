// SPDX-License-Identifier: MPL-2.0
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const G=require('../src/game.js');

test('默认战役开局、都城与地图连通',()=>{
  assert.deepEqual(G.startCount,[44,120,42,8,15,2,4,6,5,4,3,8,6,5]);
  for(const [f,faction] of G.factions.entries()){
    const s=G.create(f);
    assert.equal(s.cities.filter(c=>c.f===f).length,G.startCount[f]);
    assert.equal(s.selected,faction.home);
    assert.equal(s.cities[s.selected].f,f);
    assert.equal(G.general(s.cities[s.selected]).name,faction.lord);
    const seen=new Set([s.selected]);
    for(const id of seen)for(const n of G.neighbors[id])seen.add(n);
    assert.equal(seen.size,272);
  }
});

test('图上初始兵力、产业、城防和太守可供实时模拟直接读取',()=>{
  const {cities}=G.create();
  const assigned=new Set();
  for(const c of cities){
    assert.ok(Number.isInteger(c.troops)&&c.troops>=500);
    for(const n of [c.wall,c.farm,c.trade,c.morale])assert.ok(Number.isInteger(n)&&n>=0&&n<=100);
    if(c.hero<0)continue;
    assert.equal(G.scenario(G.defaultId).loyalty[c.hero],c.f);
    assert.ok(!assigned.has(c.hero));
    assigned.add(c.hero);
  }
  assert.ok(assigned.size>=20);
  cities[8].troops=0;
  assert.equal(G.create().cities[8].troops,18600);
});

test('所有入口只加载实时战役，不提供旧政令、回合结算或旧存档接口',()=>{
  const s=G.create();
  for(const key of ['turn','ap','nations'])assert.ok(!(key in s));
  for(const key of ['orders','develop','next','validate'])assert.ok(!(key in G));
});
