// SPDX-License-Identifier: MPL-2.0

// Close the last few metres from the assigned posts, not the other
// fighter's corrected position. The latter would cause a pursuit loop.

///|
fn close_file(a : Soldier, dt : Double, follow : Double) -> Unit {
  let mut x = 0.0
  let mut z = 0.0
  if a.foe >= 0 &&
    a.clear > 0.5 &&
    a.advancing &&
    a.speed < (if a.horse { 6.25 } else { 4.8 }) {
    let b = pool[a.foe]
    let dx = b.post_x - a.post_x
    let dz = b.post_z - a.post_z
    let len = length(dx, dz)
    if (dx * a.fx + dz * a.fz) / len.max(0.01) > 0.42 {
      let pole = a.kind == SPEAR || b.kind == SPEAR
      let space = if a.horse && b.horse {
        3.38
      } else if a.horse || b.horse {
        if pole {
          3.16
        } else {
          2.51
        }
      } else if pole {
        3.02
      } else {
        1.55
      }
      let share = if b.clear > 0.5 && !b.hold { 0.5 } else { 0.92 }
      let limit = if a.horse { 2.15 } else if pole { 1.98 } else { 1.35 }
      let amount = clamp((len - space - 0.048) * share, 0.0, limit)
      let k = amount * a.open / len
      x = dx * k
      z = dz * k
    }
  }
  let dx = x - a.step_x
  let dz = z - a.step_z
  let rate = clamp(
    (if a.horse { 4.33 } else { 2.87 }) * dt / length(dx, dz).max(0.01),
    0.0,
    follow,
  )
  a.step_x += dx * rate
  a.step_z += dz * rate
}

///|
fn unit(b : Bool) -> Double {
  if b {
    1.0
  } else {
    0.0
  }
}

// Resolve each strike in scan order. The rig handles actual blade/armour
// contact and feeds hits back into the next motion step.

///|
fn react(
  a : Soldier,
  dt : Double,
  now : Double,
  walk : Double,
  ready : Double,
  follow : Double,
  opening : Double,
  decay : Double,
) -> Unit {
  close_file(a, dt, follow)
  let charging = !a.routed &&
    a.charge_order &&
    a.speed > (if a.horse { 3.3 } else { 2.45 })
  a.open += (a.clear - a.open) * opening
  a.inward += (1.0 - a.space - a.inward) * ready
  a.butt += (a.side_room - a.butt) * walk
  a.tuck += (1.0 - a.cover - a.tuck) * ready
  a.charge += (unit(charging) - a.charge) * walk
  let age = now - a.impact_at
  if age >= 0.0 && age < 0.6 && a.foe >= 0 && age < a.impact_age {
    a.impact_age = age
    a.impact = a.power
  }
  a.impact_age += dt
  a.hit_age += dt
  a.flinch = a.hit *
    smooth(0.0, 0.063, a.hit_age) *
    (1.0 - smooth(0.087, 0.41, a.hit_age))
  a.stagger = a.impact *
    smooth(0.0, 0.083, a.impact_age) *
    (1.0 - smooth(0.1, 0.54, a.impact_age))
  a.press *= decay
  let mut want = 0.0
  let mut approach = false
  let mut threat = false
  let mut closing = 0.0
  let mut distance = 0.0
  if a.foe >= 0 && !a.routed {
    let b = pool[a.foe]
    let x = b.x - a.x
    let z = b.z - a.z
    let f = x * a.fx + z * a.fz
    let r = z * a.fx - x * a.fz
    let speed = (a.vx - b.vx) * a.fx + (a.vz - b.vz) * a.fz
    let reach = if a.horse {
      3.66
    } else if a.kind == SPEAR {
      3.46
    } else if a.kind == ARCHER {
      1.64
    } else {
      1.95
    }
    let limit = reach + (if b.horse && !a.horse { 0.9 } else { 0.0 })
    distance = length(x, z)
    closing = speed.max(0.1)
    threat = distance < limit + 0.93
    if f > 0.0 &&
      r.abs() < (if a.horse { 1.72 } else { 1.15 }) &&
      a.clear > 0.65 {
      let time = (distance - limit) / speed.max(0.08)
      want = (1.0 - smooth(limit + 0.11, limit + 0.91, distance)).max(
        1.0 - smooth(0.13, 0.45, time),
      )
      approach = time < 0.29
    }
  }
  let mut fire = a.firing && a.kind == ARCHER && !a.routed && !threat
  if a.kind == ARCHER {
    let draw = threat && !a.routed && !fire
    a.sidearm = clamp(
      a.sidearm + (if draw { dt } else { -dt }) / 0.58,
      0.0,
      1.0,
    )
    if a.sidearm > 0.05 {
      fire = false
    }
  }
  a.shoot += (unit(fire) - a.shoot) * walk
  a.melee += (want - a.melee) * ready
  a.guarding += (
      unit(!a.routed && (threat || a.engaged || charging)) - a.guarding
    ) *
    walk
  let was = a.beat
  if a.beat >= 0.0 {
    a.beat += dt / a.span
    if a.beat >= 1.0 {
      a.beat = -1.0
    }
  }
  if !approach {
    a.delay = (a.seed * 0.25).min(0.24)
  } else if a.beat < 0.0 {
    a.delay -= dt
  }
  if approach &&
    a.beat < 0.0 &&
    (a.kind != ARCHER || a.sidearm > 0.93) &&
    (charging || a.delay <= 0.0) &&
    a.shoot < 0.21 &&
    a.flinch < 0.48 {
    a.serial += 1
    a.delay = 0.035 + 0.097 * ((a.serial.to_double() * 0.57 + a.seed) % 1.0)
    a.span = (if a.horse {
        1.03
      } else if a.kind == SPEAR {
        0.96
      } else {
        0.91
      }) +
      0.16 * (a.seed - 0.5) +
      a.fatigue * 0.0016
    // A galloping rider winds up in time for contact, even at 4x.
    let eta = (distance - (if a.horse { 3.42 } else { 1.7 })) / closing
    a.beat = if charging && closing > 3.0 {
      clamp(0.376 - eta.max(0.0) / a.span, 0.0, 0.278)
    } else {
      0.0
    }
  }
  let phi = a.beat
  a.wind = smooth(0.0, 0.204, phi) *
    (1.0 - smooth(0.204, 0.388, phi)) *
    (1.0 - 0.83 * a.charge)
  a.cut = smooth(0.15, 0.406, phi) * (1.0 - smooth(0.427, 0.743, phi))
  a.follow = smooth(0.37, 0.55, phi) * (1.0 - smooth(0.57, 0.963, phi))
  a.striking = (phi > 0.168 && phi < 0.585) || (was >= 0.168 && was < 0.42)
  let attack = if a.foe >= 0 {
    let b = pool[a.foe]
    b.beat >= 0.0 && b.beat < 0.41 && b.foe == a.slot
  } else {
    false
  }
  a.defend += (unit(attack) - a.defend) * ready
}
