// SPDX-License-Identifier: MPL-2.0
// A tile owns 80 output rows and a five-row halo above and below. The
// working set stays small even when the source grid has millions of nodes.

///|
const MAX_WIDTH = 4096

///|
const ROWS = 80

///|
const HALO = 5

///|
let dem : FixedArray[Int16] = FixedArray::make(MAX_WIDTH * (ROWS + 2 * HALO), 0)

///|
let shore : FixedArray[Byte] = FixedArray::make(
  MAX_WIDTH * (ROWS + 2 * HALO),
  0,
)

///|
let horizontal : FixedArray[Byte] = FixedArray::make(MAX_WIDTH * (ROWS + 4), 0)
// The political texture fits in the same output slab as the relief bands.

///|
let pixels : FixedArray[Byte] = FixedArray::make(4 * 640 * 576, 0)

///|
#export_name("version")
pub fn version() -> Int32 {
  1
}

///|
#export_name("rows")
pub fn rows() -> Int32 {
  ROWS
}

///|
#export_name("dem")
pub fn dem_ptr() -> FixedArray[Int16] {
  dem
}

///|
#export_name("shore")
pub fn shore_ptr() -> FixedArray[Byte] {
  shore
}

///|
#export_name("pixels")
pub fn pixel_ptr() -> FixedArray[Byte] {
  pixels
}

///|
fn ocean(i : Int32) -> Int32 {
  if shore[i].to_int() > 1 {
    1
  } else {
    0
  }
}

// Coverage is the separable 1,2,3,2,1 filter used by the analytic surf.
// Clamp along the actual coastline image edges, never at a tile seam.

///|
#export_name("surface")
pub fn surface(
  width : Int32,
  height : Int32,
  first : Int32,
  count : Int32,
  simple_lakes : Int32,
) -> Int32 {
  if width < 6 ||
    width > MAX_WIDTH ||
    first < 0 ||
    count <= 0 ||
    count > ROWS ||
    first + count > height {
    return 0
  }
  for row in 0..<(count + 4) {
    let j = (first + row - 2).max(0).min(height - 1)
    let base = (j - first + HALO) * width
    let mut a = ocean(base)
    let mut b = a
    let mut c = a
    let mut d = ocean(base + 1)
    for x in 0..<width {
      let e = ocean(base + (x + 2).min(width - 1))
      horizontal[row * width + x] = (a + 2 * b + 3 * c + 2 * d + e).to_byte()
      a = b
      b = c
      c = d
      d = e
    }
  }
  for row in 0..<count {
    let z = first + row
    for x in 0..<width {
      let i = (row + HALO) * width + x
      let j = row * width + x
      let k = j * 4
      let h = dem[i].to_int()
      pixels[k] = (h >> 8).to_byte()
      pixels[k + 1] = h.to_byte()
      let mask = shore[i].to_int()
      let sum = horizontal[j].to_int() +
        2 * horizontal[j + width].to_int() +
        3 * horizontal[j + 2 * width].to_int() +
        2 * horizontal[j + 3 * width].to_int() +
        horizontal[j + 4 * width].to_int()
      if sum != 0 || mask > 1 {
        pixels[k + 2] = (if mask > 1 { (132 + mask).min(255) } else { 112 }).to_byte()
        let coverage = 0.56 * sum.to_double() / 81.0 +
          (if mask > 1 { 0.44 } else { 0.0 })
        pixels[k + 3] = (255.0 * coverage + 0.5).to_int().to_byte()
      } else {
        pixels[k + 2] = if mask == 1 && simple_lakes != 0 { 124 } else { 0 }
        if z < HALO || z >= height - HALO {
          pixels[k + 3] = 126
        } else {
          let mid = (dem[i - 5].to_int() +
            dem[i + 5].to_int() +
            dem[i - width * 5].to_int() +
            dem[i + width * 5].to_int()).to_double() *
            0.25
          pixels[k + 3] = (125.0 + (h.to_double() - mid) * 0.217)
            .max(0.0)
            .min(255.0)
            .to_int()
            .to_byte()
        }
      }
    }
  }
  1
}
