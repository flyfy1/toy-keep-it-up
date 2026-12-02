// node --test test/  (Node 23+ strips the types). Reproduces the spec's flight table (section 3, computed 2026-12-03
// by /tmp/agent-tasks/toys-batch9/calc/kick.mjs at 240 Hz; the toy steps at 120 Hz, so ±0.03 s and ±4 px), the kick
// from centring, base-first turning and the walls.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { type Body, DT, FLOOR, REACH, connects, fly, isSwipe, kick, parkArc, quarter, shadowOf, step, targetAngle } from '../src/model.ts'

const near = (a: number, b: number, tol: number, what: string) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`)

test("the spec's flight table (its gravity 1150 and drag 1.1), from a kick at base y 650", () => {
  // v0, apex, time to apex, back in the zone, on the floor, window
  const rows = [
    [640, 524, 0.43, 0.43, 1.12, 0.69],
    [730, 492, 0.48, 0.71, 1.23, 0.52],
    [820, 457, 0.52, 0.88, 1.33, 0.45],
    [910, 420, 0.57, 1.02, 1.43, 0.41],
    [1000, 381, 0.61, 1.15, 1.53, 0.38],
    [1500, 136, 0.8, 1.77, 2.07, 0.3],
  ]
  for (const [v0, top, tUp, tZone, tLand, win] of rows) {
    const r = fly(v0, 650, DT, 1150, 1.1)
    // the high kick's apex is 4.7 px lower at 120 Hz (141 vs 136): the step size, over 0.8 s at 1500 px/s
    near(r.top, top, v0 === 1500 ? 6 : 4, `apex ${v0}`)
    near(r.tUp, tUp, 0.03, `t apex ${v0}`)
    // at 640 the apex stays inside the zone: "back in the zone" is the first falling step there
    near(r.tZone, tZone, 0.03, `t zone ${v0}`)
    near(r.tLand, tLand, 0.03, `t floor ${v0}`)
    near(r.window, win, 0.03, `window ${v0}`)
  }
})

test('the floatier flight the toy uses (gravity 950, drag 1.6, phase 2): same apexes, more time', () => {
  // v0 (edge to centre, then high), apex, time to apex, back in the zone, on the floor, window. From
  // /tmp/agent-tasks/toys-batch9/kick/calc/tune2.mjs, stepped here at 120 Hz.
  const rows = [
    [665, 517, 0.46, 0.55, 1.31, 0.76],
    [852, 453, 0.55, 0.97, 1.53, 0.57],
    [1040, 382, 0.63, 1.26, 1.76, 0.5],
    [1560, 163, 0.79, 1.92, 2.34, 0.43],
  ]
  for (const [v0, top, tUp, tZone, tLand, win] of rows) {
    const r = fly(v0, 650)
    near(r.top, top, 4, `apex ${v0}`)
    near(r.tUp, tUp, 0.03, `t apex ${v0}`)
    near(r.tZone, tZone, 0.03, `t zone ${v0}`)
    near(r.tLand, tLand, 0.03, `t floor ${v0}`)
    near(r.window, win, 0.03, `window ${v0}`)
  }
  // the kick from centring spans these speeds
  assert.equal(kick(200, 200, 0).v0, 1040)
  assert.equal(kick(200 - REACH, 200, 0).v0, 665)
})

test('the shape: 0.4 s or more to react, every ordinary kick 1.3 to 1.8 s', () => {
  for (const v0 of [665, 758, 852, 946, 1040]) {
    const r = fly(v0, 650)
    assert.ok(r.tZone >= 0.4, `react ${v0}`)
    assert.ok(r.tLand >= 1.3 && r.tLand <= 1.8, `per kick ${v0}`)
  }
})

test('it rises base first and turns over near the top in about 0.2 s', () => {
  const r = fly(1000, 650)
  // the feathers are up (base down) only after the apex, and within 0.3 s of it
  assert.ok(r.turnAt > r.tUp - 0.15 && r.turnAt < r.tUp + 0.3, `turn at ${r.turnAt}, apex ${r.tUp}`)
  assert.equal(Math.abs(targetAngle(0, -500)), Math.PI)
  assert.equal(targetAngle(0, 500), 0)
  assert.equal(targetAngle(50, 50), 0) // slow: base down
})

test('the kick from centring: speed, sideways and which way', () => {
  const k0 = kick(200, 200, 0)
  assert.equal(k0.v0, 1040)
  assert.equal(k0.vx, 0)
  const kl = kick(200 - REACH, 200, 0)
  assert.equal(kl.v0, 665)
  assert.equal(kl.vx, 240) // tapped on its left: it goes right
  const kr = kick(200 + REACH / 2, 200, 100)
  assert.equal(kr.v0, 852.5)
  assert.equal(kr.vx, -120 + 30)
  assert.deepEqual([0, 0.2, 0.5, 0.9, 1].map(quarter), [0, 1, 2, 4, 4])
})

test('what connects', () => {
  assert.ok(connects(200, { x: 200, y: 600, vy: 300 }))
  assert.ok(connects(200 + REACH, { x: 200, y: 520, vy: 0 }))
  assert.ok(!connects(200 + REACH + 0.5, { x: 200, y: 600, vy: 0 }))
  assert.ok(!connects(200, { x: 200, y: 519, vy: 300 }))
  assert.ok(!connects(200, { x: 200, y: 600, vy: -101 }))
  assert.ok(connects(200, { x: 200, y: 600, vy: -99 }))
  assert.ok(isSwipe(60, 150) && !isSwipe(59, 100) && !isSwipe(80, 151))
})

test('walls bounce at half speed; a tossed one has no walls until it is inside', () => {
  const b: Body = { x: 350, y: 600, vx: 400, vy: 0, th: 0, walled: true }
  let hit = null
  for (let i = 0; i < 60 && !hit; i++) hit = step(b)
  assert.equal(hit, 'wall')
  assert.ok(b.vx < 0 && b.x === 362)
  const t: Body = { x: -20, y: 480, vx: 260, vy: -520, th: 0, walled: false }
  step(t)
  assert.equal(t.walled, false)
  for (let i = 0; i < 120; i++) step(t)
  assert.equal(t.walled, true)
  assert.ok(t.x > 28)
})

test('the park arc ends on the ledge and the shadow shrinks with height', () => {
  const e = parkArc(200, 600, 338, 242, 1)
  near(e.x, 338, 1e-9, 'x')
  near(e.y, 242, 1e-9, 'y')
  const s0 = shadowOf(FLOOR)
  const s1 = shadowOf(380)
  assert.deepEqual([s0.w, s0.a], [34, 0.3])
  near(s1.w, 16, 1e-9, 'w')
  near(s1.a, 0.1, 1e-9, 'a')
})
