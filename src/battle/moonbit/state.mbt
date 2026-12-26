// SPDX-License-Identifier: MPL-2.0

// Stable slots retain motion and attack state even when casualties change
// instance ordering. Only indices into the current frame cross back to JS.

///|
priv struct Soldier {
  slot : Int32
  mut index : Int32
  mut cell : Int32
  mut next : Int32
  mut kind : Int32
  mut side : Int32
  mut foe : Int32
  mut serial : Int32
  mut first_neighbor : Int32
  mut last_neighbor : Int32
  mut horse : Bool
  mut routed : Bool
  mut advancing : Bool
  mut charge_order : Bool
  mut hold : Bool
  mut firing : Bool
  mut engaged : Bool
  mut x : Double
  mut z : Double
  mut vx : Double
  mut vz : Double
  mut h : Double
  mut fx : Double
  mut fz : Double
  mut px : Double
  mut pz : Double
  mut tx : Double
  mut tz : Double
  mut th : Double
  mut post_x : Double
  mut post_z : Double
  mut gx : Double
  mut gz : Double
  mut scale : Double
  mut seed : Double
  mut phase : Double
  mut radius : Double
  mut weight : Double
  mut front : Double
  mut back : Double
  mut fatigue : Double
  mut impact_at : Double
  mut power : Double
  mut step_x : Double
  mut step_z : Double
  mut speed : Double
  mut gait : Double
  mut stride : Double
  mut bank : Double
  mut travel : Double
  mut inward : Double
  mut tuck : Double
  mut butt : Double
  mut side_room : Double
  mut space : Double
  mut cover : Double
  mut charge : Double
  mut guarding : Double
  mut melee : Double
  mut open : Double
  mut clear : Double
  mut shoot : Double
  mut impact : Double
  mut impact_age : Double
  mut beat : Double
  mut span : Double
  mut wind : Double
  mut cut : Double
  mut follow : Double
  mut hit : Double
  mut hit_age : Double
  mut flinch : Double
  mut delay : Double
  mut sidearm : Double
  mut stagger : Double
  mut side_step : Double
  mut press : Double
  mut defend : Double
  mut striking : Bool
}

///|
fn new_soldier(id : Int32) -> Soldier {
  {
    slot: id,
    index: -1,
    cell: 0,
    next: 0,
    kind: 0,
    side: 0,
    foe: -1,
    serial: 0,
    first_neighbor: 0,
    last_neighbor: 0,
    horse: false,
    routed: false,
    advancing: false,
    charge_order: false,
    hold: false,
    firing: false,
    engaged: false,
    x: 0.0,
    z: 0.0,
    vx: 0.0,
    vz: 0.0,
    h: 0.0,
    fx: 1.0,
    fz: 0.0,
    px: 0.0,
    pz: 0.0,
    tx: 0.0,
    tz: 0.0,
    th: 0.0,
    post_x: 0.0,
    post_z: 0.0,
    gx: 0.0,
    gz: 0.0,
    scale: 0.0,
    seed: 0.0,
    phase: 0.0,
    radius: 0.0,
    weight: 0.0,
    front: 0.0,
    back: 0.0,
    fatigue: 0.0,
    impact_at: 0.0,
    power: 0.0,
    step_x: 0.0,
    step_z: 0.0,
    speed: 0.0,
    gait: 0.0,
    stride: 0.0,
    bank: 0.0,
    travel: 0.0,
    inward: 0.0,
    tuck: 0.0,
    butt: 0.0,
    side_room: 0.0,
    space: 1.0,
    cover: 1.0,
    charge: 0.0,
    guarding: 0.0,
    melee: 0.0,
    open: 1.0,
    clear: 1.0,
    shoot: 0.0,
    impact: 0.0,
    impact_age: 10.0,
    beat: -1.0,
    span: 1.0,
    wind: 0.0,
    cut: 0.0,
    follow: 0.0,
    hit: 0.0,
    hit_age: 10.0,
    flinch: 0.0,
    delay: 0.0,
    sidearm: 0.0,
    stagger: 0.0,
    side_step: 0.0,
    press: 0.0,
    defend: 0.0,
    striking: false,
  }
}

///|
const CAPACITY = 2048

///|
const IN_WIDTH = 24

///|
const OUT_WIDTH = 51

///|
const SPEAR = 1

///|
const SWORD = 2

///|
const RIDER = 3

///|
const ARCHER = 4

///|
let pool : FixedArray[Soldier] = FixedArray::makei(CAPACITY, new_soldier)

///|
let active : FixedArray[Soldier] = FixedArray::make(CAPACITY, pool[0])

///|
let inputs : FixedArray[Double] = FixedArray::make(CAPACITY * IN_WIDTH, 0.0)

///|
let outputs : FixedArray[Double] = FixedArray::make(CAPACITY * OUT_WIDTH, 0.0)

///|
let grid : FixedArray[Int32] = FixedArray::make(65536, -1)

///|
let neighbors : FixedArray[Int32] = FixedArray::make(CAPACITY * 24, 0)

///|
#export_name("capacity")
pub fn capacity() -> Int32 {
  CAPACITY
}

///|
#export_name("inputs")
pub fn input_ptr() -> FixedArray[Double] {
  inputs
}

///|
#export_name("outputs")
pub fn output_ptr() -> FixedArray[Double] {
  outputs
}

///|
#export_name("heads")
pub fn head_ptr() -> FixedArray[Int32] {
  grid
}

///|
#export_name("neighbors")
pub fn neighbor_ptr() -> FixedArray[Int32] {
  neighbors
}

// The local renderer writes the moving post, orders and any weapon contact
// from the previous pose. Spawn/deployment also seeds the initial pose.

///|
fn read_frame(n : Int32) -> Unit {
  for i = 0; i < n; i = i + 1 {
    let k = i * IN_WIDTH
    let a = pool[inputs[k].to_int()]
    active[i] = a
    a.index = i
    let flags = inputs[k + 1].to_int()
    a.tx = inputs[k + 2]
    a.tz = inputs[k + 3]
    a.th = inputs[k + 4]
    a.post_x = inputs[k + 5]
    a.post_z = inputs[k + 6]
    a.fatigue = inputs[k + 7]
    a.impact_at = inputs[k + 8]
    a.power = inputs[k + 9]
    a.hit = inputs[k + 10]
    a.hit_age = inputs[k + 11]
    a.routed = (flags & 1) != 0
    a.advancing = (flags & 2) != 0
    a.charge_order = (flags & 4) != 0
    a.hold = (flags & 8) != 0
    a.firing = (flags & 16) != 0
    a.engaged = (flags & 32) != 0
    if (flags & 64) != 0 {
      a.kind = inputs[k + 12].to_int()
      a.horse = a.kind == RIDER
      a.side = inputs[k + 13].to_int()
      a.scale = inputs[k + 14]
      a.seed = inputs[k + 15]
      a.phase = inputs[k + 16]
      a.x = inputs[k + 17]
      a.z = inputs[k + 18]
      a.h = inputs[k + 19]
      a.vx = inputs[k + 20]
      a.vz = inputs[k + 21]
      a.gx = inputs[k + 22]
      a.gz = inputs[k + 23]
      a.fx = cosine(a.h)
      a.fz = sine(a.h)
      a.speed = 0.0
      a.gait = 0.0
      a.stride = 0.0
      a.step_x = 0.0
      a.step_z = 0.0
      a.back = if a.horse { -0.5 * a.scale } else { 0.0 }
      a.front = if a.horse { 0.84 * a.scale } else { 0.0 }
      a.radius = (if a.horse { 0.43 } else { 0.394 }) * a.scale
      a.weight = if a.horse {
        0.27
      } else if a.kind == SPEAR {
        0.82
      } else {
        1.0
      }
    }
    a.px = a.x
    a.pz = a.z
  }
}

///|
fn write_frame(n : Int32) -> Unit {
  for i = 0; i < n; i = i + 1 {
    let a = active[i]
    let k = i * OUT_WIDTH
    outputs[k + 0] = a.x
    outputs[k + 1] = a.z
    outputs[k + 2] = a.vx
    outputs[k + 3] = a.vz
    outputs[k + 4] = a.h
    outputs[k + 5] = a.fx
    outputs[k + 6] = a.fz
    outputs[k + 7] = a.gx
    outputs[k + 8] = a.gz
    outputs[k + 9] = a.step_x
    outputs[k + 10] = a.step_z
    outputs[k + 11] = a.speed
    outputs[k + 12] = a.gait
    outputs[k + 13] = a.stride
    outputs[k + 14] = a.bank
    outputs[k + 15] = a.travel
    outputs[k + 16] = a.inward
    outputs[k + 17] = a.tuck
    outputs[k + 18] = a.butt
    outputs[k + 19] = a.side_room
    outputs[k + 20] = a.space
    outputs[k + 21] = a.cover
    outputs[k + 22] = a.charge
    outputs[k + 23] = a.guarding
    outputs[k + 24] = a.melee
    outputs[k + 25] = a.open
    outputs[k + 26] = a.clear
    outputs[k + 27] = a.shoot
    outputs[k + 28] = a.impact
    outputs[k + 29] = a.impact_age
    outputs[k + 30] = a.beat
    outputs[k + 31] = a.span
    outputs[k + 32] = a.wind
    outputs[k + 33] = a.cut
    outputs[k + 34] = a.follow
    outputs[k + 35] = a.hit_age
    outputs[k + 36] = a.flinch
    outputs[k + 37] = a.delay
    outputs[k + 38] = a.sidearm
    outputs[k + 39] = a.stagger
    outputs[k + 40] = a.side_step
    outputs[k + 41] = a.press
    outputs[k + 42] = a.defend
    outputs[k + 43] = a.phase
    outputs[k + 44] = a.serial.to_double()
    outputs[k + 45] = a.cell.to_double()
    outputs[k + 46] = a.next.to_double()
    outputs[k + 47] = if a.foe < 0 {
      -1.0
    } else {
      pool[a.foe].index.to_double()
    }
    outputs[k + 48] = a.first_neighbor.to_double()
    outputs[k + 49] = a.last_neighbor.to_double()
    outputs[k + 50] = if a.striking { 1.0 } else { 0.0 }
  }
}
