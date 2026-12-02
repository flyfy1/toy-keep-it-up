// Keep It Up / 踢毽子: the shuttlecock's flight and the kick (spec section 3). Pure arithmetic, no DOM, so
// test/model.test.ts runs it under `node --test`. All numbers are scene px at 390 x 844, y downward.
//
// The state is the base's position, its velocity and θ, the angle of the feathers from straight up (0: base down,
// feathers up; π: base up). It turns toward "base leading" at up to 14 rad/s, so it rises base first, turns over at
// the top and falls base first.

/** gravity (px/s²) and linear drag (per second). Phase 2 feel pass (2026-12-03): the spec's 1150 and 1.1 (terminal
 *  1045 px/s) fell like a stone; 950 and 1.6 (terminal 594 px/s) hang at the top and come down slower, with the kick
 *  speeds raised so the apexes stay where the spec's table put them. Computed by
 *  /tmp/agent-tasks/toys-batch9/kick/calc/tune2.mjs. */
export const G = 950
export const K = 1.6
/** fixed physics step */
export const DT = 1 / 120
/** the floor: the base's y when it lies there */
export const FLOOR = 742
/** side walls (x) */
export const WALL_L = 28
export const WALL_R = 362
/** the kick zone: the base at or below this y */
export const ZONE_Y = 520
/** how far from the base (x) a tap still connects */
export const REACH = 78
/** the shuttlecock and the shoe are drawn this much larger than the spec's 40 x 66 (the lead's gate: the hero at 1x);
 *  the reach above grew with it (58 x 1.35) */
export const SCALE = 1.35
/** a kick is refused while it is already going up faster than this */
export const UP_LIMIT = -100
/** turning rate (rad/s) and the speed below which it settles base down */
export const TURN = 14
export const SLOW = 120
/** right after a kick it flips base-up fast (the shoe's hit spins it; the flip is over inside the shoe's 140 ms) */
export const FLIP_TURN = 36
export const FLIP_S = 0.12
/** taps closer than this count once (ms) */
export const DEBOUNCE = 120
/** after a drop, taps are ignored this long (ms) */
export const DROP_WAIT = 200
/** the flick off the floor */
export const FLICK = 925
/** the high kick */
export const HIGH = 1560
export const SWIPE_PX = 60
export const SWIPE_MS = 150
/** a kick at or below this base y is a save */
export const SAVE_Y = 700
/** the shoe is shown this long (ms) */
export const SHOE_MS = 140
/** lying on its side: θ in 0.15 s. The spec's 100° assumed a feather bundle with no spread; with the fan drawn, 72°
 *  (plus the 8° droop) lays the lowest feather along the floor, so its lowest pixel is at about y 756 as specified */
export const LIE = (72 * Math.PI) / 180
export const LIE_S = 0.15

/** the bells, and where each one parks on the door frame's ledge (base y 242). Spread wider than the spec's
 *  338/318/356 once the shuttlecock was drawn 1.35x: the third one's feathers stay on screen (to x 388) */
export const BELLS = [30, 60, 90] as const
export const PARK_X = [322, 294, 350] as const
export const PARK_Y = 242
export const PARK_S = 0.9
/** the next one is tossed in this long after the bell's kick (s), from here */
export const TOSS_AFTER = 1.6
export const TOSS = { x: -20, y: 480, vx: 260, vy: -520 } as const

export interface Body {
  x: number
  y: number
  vx: number
  vy: number
  th: number
  /** walls apply only once x has been inside them (a tossed one comes from off screen) */
  walled: boolean
  /** seconds of fast turning left (after a kick) */
  flip?: number
}

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
/** wrap to -π..π */
export const wrap = (a: number) => {
  a = (a + Math.PI) % (2 * Math.PI)
  if (a < 0) a += 2 * Math.PI
  return a - Math.PI
}

/** the angle it turns toward: feathers trailing (opposite the velocity), or base down when slow */
export function targetAngle(vx: number, vy: number): number {
  if (Math.hypot(vx, vy) < SLOW) return 0
  return Math.atan2(-vx, vy) + 0
}

/** one fixed step in the air (no floor). Returns 'wall' if it bounced off a side wall. */
export function step(b: Body, dt = DT, g = G, k = K): 'wall' | null {
  b.vy += (g - k * b.vy) * dt
  b.vx -= k * b.vx * dt
  b.x += b.vx * dt
  b.y += b.vy * dt
  // turning: the shortest way, and over the top by the side it drifts to when the way is a half turn
  const tg = targetAngle(b.vx, b.vy)
  let d = wrap(tg - b.th)
  if (Math.abs(d) > Math.PI - 0.05) d = (b.vx >= 0 ? -1 : 1) * Math.abs(d)
  const fast = (b.flip ?? 0) > 0
  if (fast) b.flip! -= dt
  const m = (fast ? FLIP_TURN : TURN) * dt
  b.th = wrap(b.th + clamp(d, -m, m))
  let hit: 'wall' | null = null
  if (!b.walled && b.x >= WALL_L && b.x <= WALL_R) b.walled = true
  if (b.walled) {
    if (b.x < WALL_L) {
      b.x = WALL_L
      if (b.vx < 0) b.vx = -0.5 * b.vx
      hit = 'wall'
    } else if (b.x > WALL_R) {
      b.x = WALL_R
      if (b.vx > 0) b.vx = -0.5 * b.vx
      hit = 'wall'
    }
  }
  return hit
}

/** a tap connects: near enough in x, the base low enough and not already on its way up */
export const connects = (tapX: number, b: Pick<Body, 'x' | 'y' | 'vy'>) => Math.abs(tapX - b.x) <= REACH && b.y >= ZONE_Y && b.vy > UP_LIMIT

/** the kick from how centred the tap was: c 0 (dead centre) to 1 (the edge). Tap its left side and it goes right. */
export function kick(tapX: number, x: number, vx: number) {
  const dx = tapX - x
  const c = clamp(Math.abs(dx) / REACH, 0, 1)
  const v0 = 1040 - 375 * c
  return { c, v0, vy: -v0, vx: -Math.sign(dx) * 240 * c + 0.3 * vx }
}
/** centring in quarters for GA: 0 (dead centre) to 4 */
export const quarter = (c: number) => Math.round(clamp(c, 0, 1) * 4)

/** a swipe up counts as a high kick: 60 px up within 150 ms, started within reach of the base while it is in the zone */
export const isSwipe = (dyUp: number, ms: number) => dyUp >= SWIPE_PX && ms <= SWIPE_MS

/** the flight from a kick at base y0 with speed v0 straight up, stepped at dt, to the floor (the spec's table) */
export function fly(v0: number, y0: number, dt = DT, g = G, k = K) {
  const b: Body = { x: 195, y: y0, vx: 0, vy: -v0, th: Math.PI, walled: true }
  let t = 0
  let top = y0
  let tUp = 0
  let tZone = 0
  let turnAt = -1
  for (let i = 0; i < 100000; i++) {
    step(b, dt, g, k)
    t += dt
    if (b.y < top) {
      top = b.y
      tUp = t
    }
    if (turnAt < 0 && Math.abs(b.th) < 0.15) turnAt = t
    if (b.vy > 0 && b.y >= ZONE_Y && !tZone) tZone = t
    if (b.y >= FLOOR && b.vy > 0) break
  }
  return { top, tUp, tZone, tLand: t, window: t - tZone, turnAt }
}

/** the scripted bell arc: from (x0, y0) to the ledge in PARK_S seconds, a parabola peaking 70 px above the ledge */
export function parkArc(x0: number, y0: number, x1: number, y1: number, u: number) {
  const top = Math.min(y0, y1) - 70
  // a quadratic Bézier whose middle control point makes the curve's highest point `top`
  const cy = 2 * top - (y0 + y1) / 2
  const cx = (x0 + x1) / 2
  const a = 1 - u
  return { x: a * a * x0 + 2 * a * u * cx + u * u * x1, y: a * a * y0 + 2 * a * u * cy + u * u * y1 }
}

/** the shadow on the floor: 34 px wide and 30 % black at the floor, 16 px and 10 % at y 380 */
export function shadowOf(y: number) {
  const u = clamp((FLOOR - y) / (FLOOR - 380), 0, 1)
  return { w: 34 - 18 * u, a: 0.3 - 0.2 * u }
}

const ymd = (d: Date) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()
/** red and gold feathers from 5 to 12 February 2027 */
export const isNewYear = (d: Date) => ymd(d) >= 20270205 && ymd(d) <= 20270212

/** the colour sets: four feathers each, and their tips */
export type SetId = 'a' | 'b' | 'c' | 'ny'
export const SETS: Record<SetId, string[]> = {
  a: ['#D2307A', '#2F9B5A', '#F0C22E', '#F4F1E8'],
  b: ['#2C6FBF', '#D2382B', '#F4F1E8', '#F08A2E'],
  c: ['#F4F1E8', '#F4F1E8', '#F4F1E8', '#F4F1E8'],
  ny: ['#C8281C', '#E0B040', '#C8281C', '#E0B040'],
}
/** the set after `s` (each bell brings the next) */
export const nextSet = (s: SetId): SetId => (s === 'a' ? 'b' : s === 'b' ? 'c' : s === 'c' ? 'a' : 'ny')

/** a small seeded PRNG (mulberry32) */
export function rng(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let r = Math.imul(s ^ (s >>> 15), 1 | s)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}
