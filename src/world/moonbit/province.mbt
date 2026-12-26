// SPDX-License-Identifier: MPL-2.0
// A settlement can influence a texel only within 290 projected km.
// One 320 km bin and its eight neighbours cover the whole search disc.
// Insert towns in roster order so distance ties agree with the JS map.

///|
const LIMIT = 512

///|
const SIDE = 16

///|
let centers : FixedArray[Double] = FixedArray::make(LIMIT * 2, 0.0)

///|
let counts : FixedArray[Int32] = FixedArray::make(SIDE * SIDE, 0)

///|
let candidates : FixedArray[Int32] = FixedArray::make(SIDE * SIDE * LIMIT, 0)

///|
let seeds : FixedArray[Float] = FixedArray::make(65536, 0.0)

///|
let ids : FixedArray[UInt16] = FixedArray::make(640 * 576, 65535)

///|
let houses : FixedArray[Byte] = FixedArray::make(LIMIT, 255)

///|
let palette : FixedArray[Byte] = FixedArray::make(256 * 3, 0)

///|
let factions : FixedArray[Byte] = FixedArray::make(640 * 576, 255)

///|
#export_name("centers")
pub fn center_ptr() -> FixedArray[Double] {
  centers
}

///|
#export_name("noise")
pub fn seed_ptr() -> FixedArray[Float] {
  seeds
}

///|
#export_name("owners")
pub fn owner_ptr() -> FixedArray[UInt16] {
  ids
}

///|
#export_name("houses")
pub fn house_ptr() -> FixedArray[Byte] {
  houses
}

///|
#export_name("palette")
pub fn palette_ptr() -> FixedArray[Byte] {
  palette
}

///|
fn mix(a : Double, b : Double, t : Double) -> Double {
  a + (b - a) * t
}

///|
fn noise(x : Double, z : Double) -> Double {
  let u = x.floor()
  let v = z.floor()
  let a = x - u
  let b = z - v
  let w = a * a * (3.0 - 2.0 * a)
  let t = b * b * (3.0 - 2.0 * b)
  let l = u.to_int() & 255
  let r = (l + 1) & 255
  let top = (v.to_int() & 255) << 8
  let bot = (top + 256) & 65535
  mix(
    mix(seeds[top + l].to_double(), seeds[top + r].to_double(), w),
    mix(seeds[bot + l].to_double(), seeds[bot + r].to_double(), w),
    t,
  )
}

///|
fn bin(v : Double) -> Int32 {
  (v / 320.0).to_int().min(SIDE - 1).max(0)
}

///|
#export_name("partition")
pub fn partition(
  n : Int32,
  w : Int32,
  h : Int32,
  span : Double,
  depth : Double,
) -> Int32 {
  if n < 1 || n > LIMIT || w < 1 || h < 1 || w > 640 || h > 576 {
    return 0
  }
  counts.fill(0)
  for i in 0..<n {
    let cx = bin(centers[2 * i])
    let cz = bin(centers[2 * i + 1])
    for z in (cz - 1).max(0)..<(cz + 2).min(SIDE) {
      for x in (cx - 1).max(0)..<(cx + 2).min(SIDE) {
        let cell = z * SIDE + x
        candidates[cell * LIMIT + counts[cell]] = i
        counts[cell] += 1
      }
    }
  }
  for j in 0..<h {
    let b = j.to_double()
    for i in 0..<w {
      let a = i.to_double()
      let x = a * span / w.to_double() +
        noise(a * 0.046, b * 0.046) * 21.0 +
        noise(a * 0.16, b * 0.16) * 7.0 -
        14.0
      let z = b * depth / h.to_double() +
        noise(b * 0.046, a * 0.046) * 21.0 +
        noise(b * 0.17, a * 0.17) * 7.0 -
        14.0
      let cell = bin(z) * SIDE + bin(x)
      let mut best = 290.0 * 290.0
      let mut chosen = 65535
      for p in 0..<counts[cell] {
        let index = candidates[cell * LIMIT + p]
        let dx = x - centers[index * 2]
        let dz = z - centers[index * 2 + 1]
        let dist = dx * dx + dz * dz
        if dist < best || (dist == best && chosen == 65535) {
          best = dist
          chosen = index
        }
      }
      ids[j * w + i] = chosen.to_uint16()
    }
  }
  1
}

// A captured city changes its faction, not the shape of its catchment.
// Adjacent allied catchments have no border, even after a change of hands.

///|
#export_name("paint")
pub fn paint(w : Int32, h : Int32) -> Int32 {
  if w < 1 || h < 1 || w > 640 || h > 576 {
    return 0
  }
  for i in 0..<(w * h) {
    let id = ids[i].to_int()
    let house : Byte = if id == 65535 { 255 } else { houses[id] }
    factions[i] = house
    let edge = (i % w != 0 && factions[i - 1] != house) ||
      (i >= w && factions[i - w] != house)
    let c = house.to_int() * 3
    let k = 4 * i
    pixels[k] = if edge { 253 } else { palette[c] }
    pixels[k + 1] = if edge { 192 } else { palette[c + 1] }
    pixels[k + 2] = if edge { 103 } else { palette[c + 2] }
    pixels[k + 3] = if edge { 255 } else if house == 255 { 49 } else { 148 }
  }
  1
}
