// SPDX-License-Identifier: MPL-2.0
// One set of terms for the march dialog, rival councils, strategic combat
// and the playable field. This factory also runs in the campaign Worker.
function battleRules(){
  'use strict';
  const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
  const deputy={war:65,wit:60,gov:60,name:'随军校尉'};
  const tactics=[
    {name:'稳进',factor:1,cost:1,loss:.83,desc:'稳住阵脚，交锋较缓，减少伤亡'},
    {name:'强攻',factor:1.19,cost:1.35,loss:1.17,desc:'攻势提高 19%，交锋更烈，伤亡风险更高'},
    {name:'奇袭',factor:1,cost:1.1,loss:.97,desc:'依双方主将智略差增减攻势'}
  ];
  // On the field the garrison is represented by a copy with n instead of
  // troops. A vacant civil post can still have a resident military leader.
  const leader=(city,except=-1)=>city.hero>=0&&city.hero!==except?city.hero:
    city.stationed?.find(id=>id!==except)??-1;
  function terms(a,b,tid,officers,factions){
    const tactic=tactics[tid]||tactics[0];
    const atk=officers[leader(a)],def=officers[leader(b)];
    const atkWit=atk?.wit??deputy.wit,defWit=def?.wit??deputy.wit;
    const factor=tid===2?clamp(1.06+(atkWit-defWit)*.009,.74,1.4):tactic.factor;
    const wall=clamp(b.wall??0,0,100);
    const fort=factions[b.f]?.fort?1.12:1;
    const am=clamp(a.morale??70,25,100),dm=clamp(b.morale??70,25,100);
    const attack=(.54+(atk?.war??deputy.war)*.004+am*.0026)*factor;
    const defense=(.51+(def?.war??deputy.war)*.003+dm*.002+wall*.0028)*fort;
    return {name:tactic.name,factor,loss:tactic.loss,atkWit,defWit,am,dm,attack,defense,fort,wall};
  }
  // The strike kernels already multiply by the unit's current morale.
  // Normalize once against its starting morale. Tempo affects damage on
  // BOTH sides, so accepting more losses cannot undo the assault bonus.
  function strikes(t){
    const tempo=.85*t.loss;
    return {a:tempo*t.attack*100/t.am,d:tempo*t.defense*100/t.dm};
  }
  function odds(attack,defense){
    if(!attack)return 0;
    if(!defense)return 100;
    return clamp(Math.round((1.16-defense/attack)/.32*100),0,100);
  }
  function strength(a,b,n,tid,officers,factions){
    const t=terms(a,b,tid,officers,factions);
    const attack=n*t.attack,defense=(b.troops??b.n)*t.defense;
    return {attack,defense,chance:odds(attack,defense),terms:t};
  }
  // The same opening must consume exactly one roll, whether or not a
  // battlefield is shown. Saving, loading and inspecting odds never roll.
  function draw(world){
    world.seed=(Math.imul(world.seed,1664525)+1013904223)>>>0;
    return world.seed;
  }
  function field(battle,officers,factions){
    const {attacker:a,defender:d,groups}=battle;
    const t=terms(a,d,a.tid,officers,factions);
    let attack=0,defense=0,ac=0,dc=0;
    for(const u of groups){
      if(u.count<=0||u.state==='rout')continue;
      const side=u.side,attacking=side==='a';
      const command=battle.commanders?.[side];
      // Loss of the mounted guard ends its aura and skill in live play.
      // Do not impose a second penalty, especially on tiny garrisons
      // which had no cavalry to begin with.
      const skill=u.led&&command?.present&&command.active?command.skill:null;
      const bonus=skill==='guard'?1/.75:skill==='breach'&&u.type!=='archer'?1.25:1;
      const morale=Math.max(25,u.morale)/(attacking?t.am:t.dm);
      const force=u.count*morale*Math.max(.45,1-u.fatigue/180)*bonus;
      if(attacking){attack+=force;ac+=u.count}
      else{defense+=force;dc+=u.count}
    }
    attack*=t.attack;defense*=t.defense;
    return {attack,defense,chance:odds(attack,defense),terms:t,ac,dc};
  }
  // ac/dc exclude routed companies. Their survivors still go on the
  // register, but they cannot be counted twice or brought back to fight.
  function resolve(stats,seed,n,guards){
    const {attack,defense,chance,terms:t,ac=n,dc=guards}=stats;
    const roll=(seed>>>0)/4294967296;
    const win=chance>0&&roll>=1-chance/100;
    const power=attack*(.84+roll*.32);
    const lost=clamp(Math.round(ac*clamp(.45*defense/Math.max(1,power),0,.82)*t.loss),0,Math.max(0,ac-1));
    const hit=clamp(Math.round(dc*clamp(.45*power/Math.max(1,defense),0,.88)*t.loss),0,Math.max(0,dc-1));
    return {winner:win?'attacker':'defender',reason:'auto',chance,
      attackerRemaining:n-lost,defenderRemaining:guards-hit};
  }
  return {tactics,deputy,leader,terms,strikes,strength,field,draw,resolve};
}
if(typeof module!=='undefined')module.exports={battleRules};
