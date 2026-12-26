// SPDX-License-Identifier: MPL-2.0

// Authoritative geometry for both the campaign Worker and practice.
// JS owns formation layout and caches the rotated convex hull. The input
// holds two contiguous lists of (dx, dy, nx, ny, edge length), in metres.
// Each rank contributes at most two vertices, plus the single-row pads.

///|
let hull : FixedArray[Double] = FixedArray::make(6 + 2 * 560 * 5, 0.0)

///|
#export_name("hull")
pub fn hull_ptr() -> FixedArray[Double] {
  hull
}

///|
fn stop_distance(
  ac : Bool,
  bc : Bool,
  spear_a : Bool,
  spear_b : Bool,
  af : Double,
  bf : Double,
) -> Double {
  let mounted = (if ac { af.abs() } else { 0.0 }) +
    (if bc { bf.abs() } else { 0.0 })
  let sa = spear_a && af > 0.55
  let sb = spear_b && bf > 0.55
  let extra = if sa && sb {
    1.46
  } else if sa || sb {
    if ac || bc {
      0.82
    } else {
      -0.125
    }
  } else {
    0.0
  }
  1.65 + 0.89 * mounted + extra
}

// Closest point on each opposing edge. When hulls overlap, use the
// separating axis with the least penetration instead.

///|
#export_name("measure")
pub fn measure(
  na : Int32,
  nb : Int32,
  dx : Double,
  dy : Double,
  ar : Double,
  br : Double,
  ax : Double,
  ay : Double,
  bx : Double,
  by : Double,
  a : Int32,
  b : Int32,
) -> Unit {
  let d = length(dx, dy)
  let far = d - ar - br
  let mut gap = far
  let mut nx = if d == 0.0 { dx } else { dx / d }
  let mut ny = if d == 0.0 { dy } else { dy / d }
  if far < 170.0 {
    let mut sep = -1.0e100
    let mut best = 1.0e100
    let mut sx = 0.0
    let mut sy = 0.0
    let mid = 6 + na * 5
    let end = mid + nb * 5
    for side = 0; side < 2; side = side + 1 {
      let dir = if side == 0 { 1.0 } else { -1.0 }
      let left = if side == 0 { 6 } else { mid }
      let right = if side == 0 { mid } else { end }
      let start = if side == 0 { mid } else { 6 }
      let stop = if side == 0 { end } else { mid }
      for p = left; p < right; p = p + 5 {
        let mut closest = 1.0e100
        let px = hull[p + 2]
        let py = hull[p + 3]
        for q = start; q < stop; q = q + 5 {
          let x = dx * dir + hull[q] - hull[p]
          let y = dy * dir + hull[q + 1] - hull[p + 1]
          closest = closest.min(x * px + y * py)
          let t = clamp(y * px - x * py, -hull[p + 4], 0.0)
          let vx = x + t * py
          let vy = y - t * px
          let e = vx * vx + vy * vy
          if e < best {
            best = e
            nx = vx * dir
            ny = vy * dir
          }
        }
        if closest > sep {
          sep = closest
          sx = dir * px
          sy = dir * py
        }
      }
    }
    if sep <= 1.0e-6 {
      gap = sep
      nx = sx
      ny = sy
    } else {
      gap = best.sqrt()
      nx = nx / gap
      ny = ny / gap
    }
  }
  let af = ax * nx + ay * ny
  let bf = -bx * nx - by * ny
  hull[0] = gap
  hull[1] = nx
  hull[2] = ny
  hull[3] = stop_distance(
    a == RIDER,
    b == RIDER,
    a == SPEAR,
    b == SPEAR,
    af,
    bf,
  )
  hull[4] = af
  hull[5] = bf
}

// Intersect a shallow band with each convex hull. Project the band on
// the shared tangent to determine how many files are within striking range.

///|
fn engaged_edge(
  first : Int32,
  count : Int32,
  nx : Double,
  ny : Double,
  sign : Double,
  kind : Int32,
  mid : Double,
  out : Int32,
) -> Unit {
  let end = first + count * 5
  let mut front = -1.0e100
  for p = first; p < end; p = p + 5 {
    front = front.max(sign * (hull[p] * nx + hull[p + 1] * ny))
  }
  let cut = front -
    (if kind == RIDER { 5.8 } else if kind == SPEAR { 2.75 } else { 1.76 })
  let mut d = sign * (hull[end - 5] * nx + hull[end - 4] * ny) - cut
  let mut t = hull[end - 4] * nx - hull[end - 5] * ny
  let mut lo = 1.0e100
  let mut hi = -1.0e100
  for p = first; p < end; p = p + 5 {
    let along = sign * (hull[p] * nx + hull[p + 1] * ny) - cut
    let side = hull[p + 1] * nx - hull[p] * ny
    if along >= 0.0 {
      lo = lo.min(side)
      hi = hi.max(side)
    }
    if (along >= 0.0) != (d >= 0.0) {
      let edge = t + (side - t) * d / (d - along)
      lo = lo.min(edge)
      hi = hi.max(edge)
    }
    d = along
    t = side
  }
  let pad = if kind == RIDER { 1.06 } else { 0.58 }
  hull[out] = mid + lo - pad
  hull[out + 1] = mid + hi + pad
}

///|
#export_name("frontage")
pub fn frontage(
  na : Int32,
  nb : Int32,
  nx : Double,
  ny : Double,
  a : Int32,
  b : Int32,
  ma : Double,
  mb : Double,
  files : Double,
) -> Double {
  engaged_edge(6, na, nx, ny, 1.0, a, ma, 0)
  engaged_edge(6 + 5 * na, nb, nx, ny, -1.0, b, mb, 2)
  let width = hull[1].min(hull[3]) - hull[0].max(hull[2])
  ((width + 0.8) / (0.74 * files)).max(0.12).sqrt().min(1.0)
}
