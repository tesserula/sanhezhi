// SPDX-License-Identifier: MPL-2.0

// Metres. Build the broad phase once per substep and reuse pairs until
// accumulated corrections exceed the guard band. A full list is reported
// before publishing any changes, so JS can repeat the whole step safely.

///|
let pairs : FixedArray[Int32] = FixedArray::make(65536, 0)

///|
let shifts : FixedArray[Int32] = [-257, -256, -255, -1, 0, 1, 255, 256, 257]

///|
fn candidates(n : Int32) -> Int32 {
  grid.fill(-1)
  for i = 0; i < n; i = i + 1 {
    let a = active[i]
    let x = (a.x / 3.75).floor().to_int() + 128
    let z = (a.z / 3.75).floor().to_int() + 128
    let cell = ((z & 255) << 8) | (x & 255)
    a.next = grid[cell]
    a.cell = cell
    grid[cell] = i
  }
  let mut count = 0
  for i = 0; i < n; i = i + 1 {
    let a = active[i]
    for k = 0; k < 9; k = k + 1 {
      let mut j = grid[(a.cell + shifts[k]) & 65535]
      while j > i {
        let b = active[j]
        let dx = a.x - b.x
        let dz = a.z - b.z
        let bound = a.front + b.front + a.radius + b.radius + 0.154
        if dx * dx + dz * dz < bound * bound {
          if count == pairs.length() {
            return -1
          }
          pairs[count] = (i << 16) | j
          count += 1
        }
        j = b.next
      }
    }
  }
  count
}

// Mounted fighters use a segment with rounded ends. Only relative velocity
// along the contact normal is removed, so ranks can brush past each other.

///|
fn pair(a : Soldier, b : Soldier) -> Double {
  let mut x = b.x - a.x
  let mut z = b.z - a.z
  let r = a.radius + b.radius
  if a.horse || b.horse {
    let da = x * a.fx + z * a.fz
    let db = x * b.fx + z * b.fz
    let k = a.fx * b.fx + a.fz * b.fz
    let mut s = ((da - k * db) / (1.0 - k * k).max(1.0e-7))
      .min(a.front)
      .max(a.back)
    let t = (k * s - db).min(b.front).max(b.back)
    s = (da + k * t).min(a.front).max(a.back)
    x += t * b.fx - s * a.fx
    z += t * b.fz - s * a.fz
  }
  let d2 = x * x + z * z
  if d2 >= (r - 0.0002) * (r - 0.0002) {
    return 0.0
  }
  let d = d2.sqrt()
  if d > 0.0001 {
    x = x / d
    z = z / d
  } else {
    x = -a.fz
    z = a.fx
    if (b.x - a.x) * x + (b.z - a.z) * z < 0.0 {
      x = -x
      z = -z
    }
  }
  let wa = a.weight / (a.weight + b.weight)
  let wb = 1.0 - wa
  let dist = r - d
  let push = dist + (0.33 * dist).min(0.01)
  a.x -= x * push * wa
  a.z -= z * push * wa
  b.x += x * push * wb
  b.z += z * push * wb
  let v = (a.vx - b.vx) * x + (a.vz - b.vz) * z
  if v > 0.0 {
    a.vx -= x * v * wa
    a.vz -= z * v * wa
    b.vx += x * v * wb
    b.vz += z * v * wb
    if v > 1.25 {
      a.press = a.press.max((wa * v * 0.26).min(0.95))
      b.press = b.press.max((wb * v * 0.26).min(0.95))
    }
  }
  dist
}

///|
fn constrain(n : Int32, passes : Int32) -> Bool {
  let mut count = candidates(n)
  if count < 0 {
    return false
  }
  let mut drift = 0.0
  for pass = 0; pass < passes; pass = pass + 1 {
    let mut worst = 0.0
    for k = 0; k < count; k = k + 1 {
      let c = pairs[k]
      worst = worst.max(pair(active[c >> 16], active[c & 65535]))
    }
    if worst < 0.002 || (pass >= 3 && worst < 0.013) {
      break
    }
    drift += worst
    if worst > 0.089 || drift > 0.23 {
      count = candidates(n)
      if count < 0 {
        return false
      }
      drift = 0.0
    }
  }
  true
}
