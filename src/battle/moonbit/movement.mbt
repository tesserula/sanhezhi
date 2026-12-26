// SPDX-License-Identifier: MPL-2.0

///|
const TAU = 6.283185307179586

///|
fn wrap(x : Double) -> Double {
  x - TAU * (0.5 + x / TAU).floor()
}

///|
fn clamp(v : Double, lo : Double, hi : Double) -> Double {
  v.min(hi).max(lo)
}

// Targets follow the formation. A new rank assignment changes the desired
// velocity, never the current position. Cap acceleration and turn rate.

///|
fn advance(
  a : Soldier,
  dt : Double,
  t : Double,
  inv : Double,
  slowing : Double,
  lean : Double,
) -> Unit {
  let dx = a.gx + (a.tx - a.gx) * t - a.x
  let dz = a.gz + (a.tz - a.gz) * t - a.z
  let desired_x = (a.tx - a.gx) * inv
  let desired_z = (a.tz - a.gz) * inv
  let x = desired_x + (dx - desired_x * dt) * 8.0
  let z = desired_z + (dz - desired_z * dt) * 8.0
  let cap = if a.horse { 17.5 } else { 8.6 }
  let v2 = x * x + z * z
  let k = if v2 > cap * cap { cap / v2.sqrt() } else { 1.0 }
  let ax = x * k - a.vx
  let az = z * k - a.vz
  let accel = (if a.horse { 22.0 } else { 18.0 }) * dt
  let rate = if a.vx * ax + a.vz * az < 0.0 {
    slowing
  } else if ax * ax + az * az > accel * accel {
    accel / (ax * ax + az * az).sqrt()
  } else {
    1.0
  }
  a.vx += rate * ax
  a.vz += rate * az
  let mut h = a.th
  if a.foe >= 0 && !a.routed && a.speed < (if a.horse { 4.0 } else { 2.5 }) {
    let b = pool[a.foe]
    let towards = angle(b.z - a.z, b.x - a.x)
    let arc = if a.open < 0.48 { 0.146 } else { TAU * 0.5 }
    h += clamp(wrap(towards - h), -arc, arc)
  } else if v2 > 1.5 && a.speed > 1.4 {
    h += wrap(angle(a.vz, a.vx) - h) * smooth(1.4, 3.8, a.speed)
  }
  let limit = (if a.horse { 2.4 } else { 4.9 }) * dt
  let turn = clamp(wrap(h - a.h), -limit, limit)
  a.h = wrap(a.h + turn)
  a.fx = cosine(a.h)
  a.fz = sine(a.h)
  a.bank += (turn / dt - a.bank) * lean
  a.x += a.vx * dt
  a.z += a.vz * dt
}

// Integrating actual displacement keeps a foot or hoof planted through
// speed changes and pauses. One gait cycle is two steps or one canter.

///|
fn locomotion(a : Soldier, dt : Double, blend : Double) -> Unit {
  let dx = a.x - a.px
  let dz = a.z - a.pz
  let distance = length(dx, dz)
  let limit = if a.horse { 18.0 } else { 9.0 }
  let speed = limit.min(distance / dt)
  a.speed += (speed - a.speed) * blend
  let v = a.speed / a.scale
  a.gait += (smooth(0.05, 0.94, v) - a.gait) * blend
  a.stride = if a.horse {
    clamp(1.55 + 0.32 * v, 1.55, 6.25)
  } else {
    clamp(1.12 + 0.263 * v, 1.12, 3.0)
  }
  a.phase = (a.phase + TAU * distance.min(dt * limit) / (a.stride * a.scale)) %
    TAU
  let k = a.gait / distance.max(dt * 0.6)
  a.travel += ((dx * a.fx + dz * a.fz) * k - a.travel) * blend
  a.side_step += ((dz * a.fx - dx * a.fz) * k - a.side_step) * blend
  a.gx = a.tx
  a.gz = a.tz
}
