// SPDX-License-Identifier: MPL-2.0

///|
fn smooth(l : Double, r : Double, x : Double) -> Double {
  let k = ((x - l) / (r - l)).min(1.0).max(0.0)
  k * k * (3.0 - 2.0 * k)
}
// Friendly indices and complemented hostile indices share a packed list.
// Its stable scan order also determines the weapon rig's tie breaks.

///|
fn sense(n : Int32) -> Bool {
  let mut cursor = 0
  for j = 0; j < n; j = j + 1 {
    let a = active[j]
    a.first_neighbor = cursor
    let fx = a.fx
    let fz = a.fz
    let pole = a.horse || a.kind == SPEAR
    let near = if pole { 7.45 } else { 3.68 }
    let lane = (if a.horse { 0.405 } else { 0.304 }) * a.scale
    let span = if pole { 2 } else { 1 }
    let mut target = -1
    let mut score = 1.0e6
    let mut space = 1.0
    let mut cover = 1.0
    let mut clear = 1.0
    let mut room = 0.0
    for cz = -span; cz <= span; cz = cz + 1 {
      for cx = -span; cx <= span; cx = cx + 1 {
        let mut i = grid[(a.cell + 256 * cz + cx) & 65535]
        while i >= 0 {
          let b = active[i]
          i = b.next
          if b.index == j {
            continue
          }
          let x = b.x - a.x
          let z = b.z - a.z
          let d2 = x * x + z * z
          if d2 > near * near {
            continue
          }
          let along = x * fx + z * fz
          let right = z * fx - x * fz
          if b.side == a.side {
            let size = b.scale
            if right > -0.83 &&
              right < 1.54 &&
              along > (if pole { -2.43 } else { -0.61 }) &&
              along < (if pole { 3.8 } else { 1.84 }) {
              if cursor == neighbors.length() {
                return false
              }
              neighbors[cursor] = b.index
              cursor += 1
            }
            if along.abs() < 0.84 && right.abs() < 1.54 {
              let gap = (right.abs() + 0.27 * along.abs()) / (a.scale + size)
              if right > 0.0 {
                space = space.min(smooth(0.396, 0.573, gap))
              } else {
                cover = cover.min(smooth(0.396, 0.573, gap))
              }
            }
            let bx = b.fx
            let bz = b.fz
            let front = b.front
            if (b.kind == SPEAR || b.kind == SWORD) &&
              along > -2.4 &&
              along < 3.8 &&
              right > -0.85 &&
              right < 1.58 {
              let c = fx * bx + fz * bz
              let s = fx * bz - fz * bx
              let center = right + (0.39 * s - 0.184 * c) * size
              let lateral = (center - lane).abs() -
                (0.33 * c.abs() + 0.052) * size
              let ahead = along + (0.39 * c + 0.184 * s) * size
              if ahead > 0.11 {
                let end = if pole {
                  smooth(3.13, 3.91, ahead)
                } else {
                  smooth(1.45, 1.97, ahead)
                }
                clear = clear.min(smooth(-0.014, 0.093, lateral).max(end))
              } else if pole && ahead > -1.88 && lateral < 0.14 {
                let shift = (1.0 - smooth(-0.06, 0.14, lateral)) *
                  (if center < lane { 1.0 } else { -0.7 })
                if shift.abs() > room.abs() {
                  room = shift
                }
              }
            }
            if along > 0.08 && along < (if pole { 3.84 } else { 1.96 }) + front {
              let cross = bz * fx - bx * fz
              let width = b.radius + cross.abs() * front
              let lateral = (right - (if a.horse { 0.39 } else { 0.27 })).abs() -
                width
              let end = if pole {
                smooth(3.25, 3.84, along - front)
              } else {
                smooth(1.36, 1.96, along - front)
              }
              clear = clear.min(smooth(-0.04, 0.18, lateral).max(end))
            }
            continue
          }
          if a.routed || b.routed || (along < -0.4 && a.speed > 2.0) {
            continue
          }
          if along > 0.0 &&
            along < (if pole { 4.37 } else { 2.59 }) &&
            (right - 0.24).abs() < 1.28 {
            if cursor == neighbors.length() {
              return false
            }
            neighbors[cursor] = -1 - b.index
            cursor += 1
          }
          let weight = d2 +
            0.75 * (right - 0.32).abs() +
            (-along).max(0.0) * 2.6
          let rank = weight * (if a.foe == b.slot { 0.76 } else { 1.0 })
          if rank < score {
            score = rank
            target = b.slot
          }
        }
      }
    }
    a.last_neighbor = cursor
    a.foe = target
    a.clear = clear
    a.space = space
    a.cover = cover
    a.side_room = room
  }
  true
}
