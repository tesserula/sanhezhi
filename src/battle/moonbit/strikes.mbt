// SPDX-License-Identifier: MPL-2.0

// Formation combat is independent of the individual fighter animation.
// The host supplies the campaign's unit, terrain and commander modifiers.
// Keep fractional losses until guard, coverage and casualty limits are
// applied, including for a volley already in flight when a save is loaded.

///|
let strike : FixedArray[Double] = FixedArray::make(6, 0.0)

///|
#export_name("strike")
pub fn strike_ptr() -> FixedArray[Double] {
  strike
}

///|
#export_name("volley")
pub fn volley(
  attack : Double,
  count : Double,
  morale : Double,
  weather : Double,
  hero : Double,
  missile : Double,
  scatter : Int32,
  height : Double,
  armor : Double,
) -> Double {
  let mut damage = attack *
    (count / 100.0) *
    (morale / 100.0).max(0.28) *
    weather *
    hero
  damage *= missile *
    (if scatter == 1 { 0.7 } else { 1.0 }) *
    (1.0 + clamp(height, -2.0, 3.0) * 0.04)
  damage *= (1.0 - armor * 0.16).max(0.5)
  damage * 2.4
}

// Resolve a whole stroke, including the one-shot cavalry impulse. The
// return buffer carries damage, shock, momentum, force, push and recoil.

///|
#export_name("melee")
pub fn melee(
  attacker : Int32,
  defender : Int32,
  side : Int32,
  line : Int32,
  scatter : Int32,
  attack : Double,
  count : Double,
  morale : Double,
  fatigue : Double,
  formation : Double,
  front : Double,
  hero : Double,
  armor : Double,
  height : Double,
  frontage : Double,
  breach : Int32,
  can_charge : Int32,
  pace : Double,
  runup : Double,
  facing : Double,
  enemy_pace : Double,
  charge : Double,
  mass : Double,
  enemy_mass : Double,
) -> Unit {
  let flank = if side == 2 { 1.55 } else if side == 1 { 1.28 } else { 1.0 }
  let mut damage = attack *
    (count / 100.0) *
    (morale / 100.0).max(0.25) *
    (1.0 - fatigue / 180.0).max(0.45) *
    formation *
    front *
    flank *
    hero
  damage *= (1.0 - armor * 0.2).max(0.48) *
    (1.0 + clamp(height, -2.5, 3.5) * 0.035)
  damage *= frontage
  if breach != 0 {
    damage *= 1.25
  }
  let mounted = attacker == RIDER
  let shield_wall = side == 0 && line != 0 && defender == SPEAR
  let brace = shield_wall && enemy_pace < 2.0
  let momentum = clamp(pace / (if mounted { 13.0 } else { 6.4 }), 0.0, 1.0) *
    clamp(runup / (if mounted { 14.0 } else { 5.0 }), 0.0, 1.0) *
    facing.max(0.0)
  strike[2] = 0.0
  if can_charge != 0 && momentum > 0.12 {
    let force = momentum * (if brace { 0.2 } else { 1.0 })
    damage *= 1.0 + (charge - 1.0) * force
    strike[2] = momentum
    strike[3] = force
    strike[4] = force * mass / enemy_mass * (if mounted { 3.6 } else { 1.7 })
    strike[5] = (if brace { 3.2 } else { 0.72 }) * momentum
  }
  if attacker == SPEAR && defender == RIDER {
    damage *= 1.62
  }
  if mounted && (defender == ARCHER || scatter != 0) {
    damage *= 1.32
  }
  if attacker == SWORD && defender == SPEAR && side != 0 {
    damage *= 1.18
  }
  if shield_wall {
    damage *= 0.86
  }
  strike[0] = damage * 2.1
  strike[1] = if side == 2 { 2.4 } else if side == 1 { 1.3 } else { 0.4 }
}
