// SPDX-License-Identifier: MPL-2.0

// Use the same ECMA-262 math operations on both sides of the replay test.

///|
extern "wasm" fn sine(x : Double) -> Double = "math" "sin"

///|
extern "wasm" fn cosine(x : Double) -> Double = "math" "cos"

///|
extern "wasm" fn angle(y : Double, x : Double) -> Double = "math" "atan2"

///|
extern "wasm" fn exp(x : Double) -> Double = "math" "exp"

///|
extern "wasm" fn length(x : Double, z : Double) -> Double = "math" "hypot"

///|
#export_name("version")
pub fn version() -> Int32 {
  1
}

// One call per rendered motion step. A zero result leaves the previous JS
// snapshot intact. Never return a partially solved frame to the renderer.

///|
#export_name("step")
pub fn step(n : Int32, dt : Double, now : Double, deployment : Int32) -> Int32 {
  if n < 0 || n > CAPACITY || dt <= 0.0 {
    return 0
  }
  read_frame(n)
  if deployment != 0 {
    if !constrain(n, 4) {
      return 0
    }
  } else {
    for i = 0; i < n; i = i + 1 {
      let a = active[i]
      if a.foe >= 0 {
        let other = pool[a.foe]
        if other.index >= n || active[other.index].slot != a.foe {
          a.foe = -1
        }
      }
    }
    let steps = (dt * 32.0).ceil().to_int().max(1)
    let h = dt / steps.to_double()
    let foot = 1.0 - exp(-h * 32.0)
    let mounted = 1.0 - exp(-h * 28.0)
    let lean = 1.0 - exp(-h * 7.0)
    for j = 1; j <= steps; j = j + 1 {
      let t = j.to_double() / steps.to_double()
      for i = 0; i < n; i = i + 1 {
        let a = active[i]
        advance(a, h, t, 1.0 / dt, if a.horse { mounted } else { foot }, lean)
      }
      if !constrain(n, if j == steps { 29 } else { 8 }) {
        return 0
      }
    }
    let ready = 1.0 - exp(-dt * 15.0)
    for i = 0; i < n; i = i + 1 {
      locomotion(active[i], dt, ready)
    }
    if !sense(n) {
      return 0
    }
    let walk = 1.0 - exp(-dt * 12.0)
    let follow = 1.0 - exp(-dt * 6.7)
    let narrow = 1.0 - exp(-dt * 21.0)
    let wide = 1.0 - exp(-dt * 9.0)
    let decay = exp(-dt * 6.0)
    for i = 0; i < n; i = i + 1 {
      let a = active[i]
      react(
        a,
        dt,
        now,
        walk,
        ready,
        follow,
        if a.clear < a.open {
          narrow
        } else {
          wide
        },
        decay,
      )
    }
  }
  write_frame(n)
  1
}
