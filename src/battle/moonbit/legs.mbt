// SPDX-License-Identifier: MPL-2.0
// The rig uploads 24 affine transforms (three RGBA texels each) per row.
// Share the live palette with Three.js so no matrix readback is needed.

///|
const BONE_ROW : Int32 = 24 * 12

///|
const BONE_ROWS : Int32 = 4 * 576

///|
const LEG_WIDTH = 40

///|
const BATCH = 64

///|
let boot_sin : Double = sine(0.063 * 0.5)

///|
let boot_cos : Double = cosine(0.063 * 0.5)

///|
let bones : FixedArray[Float] = FixedArray::make(BONE_ROWS * BONE_ROW, 0.0)

///|
let legs : FixedArray[Double] = FixedArray::make(BATCH * LEG_WIDTH, 0.0)

///|
let bind : FixedArray[Double] = FixedArray::make(18, 0.0)

///|
let directions : FixedArray[Double] = FixedArray::make(18, 0.0)

///|
let lengths : FixedArray[Double] = FixedArray::make(18, 0.0)

///|
#export_name("bones")
pub fn bones_ptr() -> FixedArray[Float] {
  bones
}

///|
#export_name("legFrame")
pub fn leg_frame_ptr() -> FixedArray[Double] {
  legs
}

///|
#export_name("legBind")
pub fn leg_bind_ptr() -> FixedArray[Double] {
  bind
}

///|
/// The rest pose only changes when a rig is installed. Derive directions
/// from the mesh pivots once, including the slight toe-out of each shin.
#export_name("prepareLegs")
pub fn prepare_legs(stride : Int32, floats : Int32) -> Int32 {
  if stride != LEG_WIDTH || floats != BONE_ROWS * BONE_ROW {
    return 0
  }
  for i in 0..<4 {
    let b = 9 * (i / 2) + 3 * (i % 2)
    let dx = bind[b + 3] - bind[b]
    let dy = bind[b + 4] - bind[b + 1]
    let dz = bind[b + 5] - bind[b + 2]
    let l = norm3(dx, dy, dz)
    if l <= 0.0 {
      return 0
    }
    let inv = 1.0 / l
    lengths[b] = l
    directions[b] = dx * inv
    directions[b + 1] = dy * inv
    directions[b + 2] = dz * inv
  }
  BATCH
}

///|
/// Rotate the mesh about its bind joint, stretch only along the bone axis
/// and write the translation in the fourth component of each texel.
fn affine(
  i : Int32,
  origin : Int32,
  tx : Double,
  ty : Double,
  tz : Double,
  x : Double,
  y : Double,
  z : Double,
  w : Double,
  u : Double,
  v : Double,
  s : Double,
  dx : Double,
  dy : Double,
  dz : Double,
) -> Unit {
  let ox = bind[origin]
  let oy = bind[origin + 1]
  let oz = bind[origin + 2]
  let mut a = 1.0 - 2.0 * (y * y + z * z)
  let mut b = 2.0 * (x * y + w * z)
  let mut c = 2.0 * (x * z - w * y)
  let mut d = 2.0 * (x * y - w * z)
  let mut e = 1.0 - 2.0 * (x * x + z * z)
  let mut f = 2.0 * (y * z + w * x)
  let mut g = 2.0 * (x * z + w * y)
  let mut h = 2.0 * (y * z - w * x)
  let mut k = 1.0 - 2.0 * (x * x + y * y)
  // The rigid boot has no stretch. Preserve the sign of zero in its
  // transform so the GPU palette is byte-identical to the CPU replay.
  if u != 0.0 || v != 0.0 || s != 0.0 {
    a += dx * u
    b += dy * u
    c += dz * u
    d += dx * v
    e += dy * v
    f += dz * v
    g += dx * s
    h += dy * s
    k += dz * s
  }
  bones[i] = Float::from_double(a)
  bones[i + 1] = Float::from_double(b)
  bones[i + 2] = Float::from_double(c)
  bones[i + 3] = Float::from_double(tx - ox * a - oy * d - oz * g)
  bones[i + 4] = Float::from_double(d)
  bones[i + 5] = Float::from_double(e)
  bones[i + 6] = Float::from_double(f)
  bones[i + 7] = Float::from_double(ty - ox * b - oy * e - oz * h)
  bones[i + 8] = Float::from_double(g)
  bones[i + 9] = Float::from_double(h)
  bones[i + 10] = Float::from_double(k)
  bones[i + 11] = Float::from_double(tz - ox * c - oy * f - oz * k)
}

///|
fn norm3(x : Double, y : Double, z : Double) -> Double {
  (x * x + y * y + z * z).sqrt()
}

///|
/// Match Quaternion.setFromUnitVectors, including the antiparallel case.
fn limb(
  at : Int32,
  b : Int32,
  x : Double,
  y : Double,
  z : Double,
  ex : Double,
  ey : Double,
  ez : Double,
) -> Unit {
  let m = norm3(ex - x, ey - y, ez - z)
  let dl = 1.0 / m.max(0.00001)
  let sx = directions[b]
  let sy = directions[b + 1]
  let sz = directions[b + 2]
  let dx = (ex - x) * dl
  let dy = (ey - y) * dl
  let dz = (ez - z) * dl
  let mut qw = sx * dx + sy * dy + sz * dz + 1.0
  let mut qx = sy * dz - sz * dy
  let mut qy = sz * dx - sx * dz
  let mut qz = sx * dy - sy * dx
  if qw < 2.220446049250313e-16 {
    qw = 0.0
    if sx.abs() > sz.abs() {
      qx = -sy
      qy = sx
      qz = 0.0
    } else {
      qx = 0.0
      qy = -sz
      qz = sy
    }
  }
  let inv = 1.0 / (qx * qx + qy * qy + qz * qz + qw * qw).sqrt()
  let stretch = m / lengths[b] - 1.0
  affine(
    at,
    b,
    x,
    y,
    z,
    qx * inv,
    qy * inv,
    qz * inv,
    qw * inv,
    sx * stretch,
    sy * stretch,
    sz * stretch,
    dx,
    dy,
    dz,
  )
}

///|
/// Bend the knee toward the outward pole. Keep the full-precision joint
/// available to the shield solver before quantizing the skinning matrices.
fn knee(
  base : Int32,
  side : Double,
  i : Int32,
  out : Int32,
  b : Int32,
  hx : Double,
  hy : Double,
  hz : Double,
  x : Double,
  y : Double,
  z : Double,
) -> Unit {
  let l = norm3(x - hx, y - hy, z - hz).max(0.001)
  let inv = 1.0 / l
  let dx = (x - hx) * inv
  let dy = (y - hy) * inv
  let dz = (z - hz) * inv
  let along = (l * l + 0.419 * 0.419 - 0.416 * 0.416) / (2.0 * l)
  let offset = (0.419 * 0.419 - along * along).max(0.00012).sqrt()
  let dot = -(side * 0.13 * dx - dz)
  let px = side * 0.13 + dx * dot
  let py = 0.0 + dy * dot
  let pz = -1.0 + dz * dot
  let plen = norm3(px, py, pz)
  let unit = if plen == 0.0 { 1.0 } else { 1.0 / plen }
  let kx = dx * along + hx + px * unit * offset
  let ky = dy * along + hy + py * unit * offset
  let kz = dz * along + hz + pz * unit * offset
  legs[out + 3] = kx
  legs[out + 4] = ky
  legs[out + 5] = kz
  limb(base + (1 + i) * 12, b, hx, hy, hz, kx, ky, kz)
  limb(base + (7 + i) * 12, b + 3, kx, ky, kz, x, y, z)
}

///|
/// Solve both legs together. Each frame carries the previous ground
/// anchors with the actor, independent of its current palette row.
fn stance(p : Int32, base : Int32) -> Unit {
  let phase = legs[p + 1] / TAU
  let gait = legs[p + 2]
  let scale = legs[p + 4]
  let run = smooth(1.25, 5.4, legs[p + 3] / scale)
  let stride = legs[p + 5]
  let duty = (0.59 - 0.266 * run).min(0.93 / stride)
  let brace = legs[p + 8] * (1.0 - 0.7 * gait)
  let flinch = legs[p + 9]
  let fx = legs[p + 17]
  let fz = legs[p + 18]
  let mut planted = legs[p + 19].to_int()
  let mut down = 0
  for i in 0..<2 {
    let side = (2 * i - 1).to_double()
    let b = i * 9
    let c0 = phase + 0.5 * i.to_double()
    let c = c0 - c0.floor()
    let u = clamp((c - duty) / (1.0 - duty), 0.0, 1.0)
    let rise = if u == 0.0 { 0.0 } else { sine(TAU * 0.5 * u) }
    let lift = rise * rise
    let step = (c - 0.5 * duty - smooth(0.0, 1.0, u)) * stride
    let mut x = bind[b + 6] +
      (side * (0.035 * brace + 0.011 * gait * lift) - step * legs[p + 7])
    let y = bind[b + 7] +
      (lift * gait * (0.112 + 0.131 * run) + 0.026 * flinch * i.to_double())
    let mut z = bind[b + 8] +
      (
        step * legs[p + 6] +
        side * (0.128 * brace + 0.069 * legs[p + 10]) +
        0.084 * flinch * i.to_double()
      )
    let mask = 1 << i
    let anchor = p + 20 + i * 3
    if c < duty && gait > 0.44 {
      if (planted & mask) != 0 {
        let ax = legs[anchor] - legs[p + 14]
        let az = legs[anchor + 2] - legs[p + 16]
        let lateral = (az * fx - ax * fz) / scale
        let forward = (-ax * fx - az * fz) / scale
        let d = (lateral - x) * (lateral - x) + (forward - z) * (forward - z)
        let k = (1.0 - smooth(0.026, 0.112, d)) *
          (1.0 - smooth(duty * 0.81, duty, c))
        x += (lateral - x) * k
        z += (forward - z) * k
      } else {
        legs[anchor] = legs[p + 14] - (x * fz + z * fx) * scale
        legs[anchor + 1] = legs[p + 15] + y * scale
        legs[anchor + 2] = legs[p + 16] + (x * fx - z * fz) * scale
        planted = planted | mask
        down = down | mask
      }
    } else {
      planted = planted & (3 - mask)
    }
    let out = p + 27 + i * 6
    legs[out] = x
    legs[out + 1] = y
    legs[out + 2] = z
    let hz = bind[b + 2] + legs[p + 13]
    knee(
      base,
      side,
      i,
      out,
      b,
      bind[b] + legs[p + 11],
      bind[b + 1] + legs[p + 12],
      hz + clamp((z - hz) * 0.212, -0.102, 0.102),
      x,
      y,
      z,
    )
    let roll = if u == 0.0 {
      -0.0
    } else {
      -lift * gait * (0.21 + 0.56 * run) * sine(TAU * 0.5 * (u + 0.26))
    }
    let sx = if roll == 0.0 { roll } else { sine(roll * 0.5) }
    let cx = if roll == 0.0 { 1.0 } else { cosine(roll * 0.5) }
    let sy = -side * boot_sin
    let cy = boot_cos
    affine(
      base + (18 + i) * 12,
      b + 6,
      x,
      y,
      z,
      sx * cy + cx * sy * 0.0,
      cx * sy,
      0.0 - sx * sy,
      cx * cy,
      0.0,
      0.0,
      0.0,
      0.0,
      0.0,
      0.0,
    )
  }
  legs[p + 19] = planted.to_double()
  legs[p + 26] = down.to_double()
}

///|
#export_name("solveLegs")
pub fn solve_legs(n : Int32) -> Int32 {
  if n < 0 || n > BATCH {
    return 0
  }
  for i in 0..<n {
    let p = i * LEG_WIDTH
    let row = legs[p].to_int()
    if row < 0 || row >= BONE_ROWS {
      return 0
    }
    stance(p, row * BONE_ROW)
  }
  1
}
