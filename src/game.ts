// Keep It Up / 踢毽子: a feather shuttlecock in a school corridor in winter. Tap under it while it is low and a padded
// cotton shoe kicks it back up; how centred the tap was decides how high and which way. It rises base first, turns
// over at the top and falls base first. Miss and it lies on the concrete; the next tap flicks it up again. At 30 the
// bell rings and the kick lands it on top of the door frame. The numbers are model.ts; the corridor scene.ts; the
// shuttlecock, the shoe and the bell art.ts.
//
// Two canvases: the corridor (drawn once per resize) and the live layer, redrawn only while something moves. Physics
// runs in fixed 1/120 s steps on a game clock, so a `?shot=` still is the real state at a scripted moment.
import {
  BELLS, DEBOUNCE, DROP_WAIT, DT, FLICK, FLIP_S, FLOOR, HIGH, LIE, LIE_S, PARK_S, PARK_X, PARK_Y, REACH, SAVE_Y, SCALE, SHOE_MS, TOSS, TOSS_AFTER,
  type Body, type SetId, clamp, connects, isNewYear, isSwipe, kick, nextSet, parkArc, shadowOf, step, wrap,
} from './model'
import { ROOT_Y, type Spr, bakeBase, bakeBell, bakeFeathers, bakeMote, bakeShoe, put } from './art'
import { BELL, DOOR_WIN, drawScene } from './scene'
import { sound } from './sound'

const Q = new URLSearchParams(location.search)
const SHOT = Q.get('shot')
const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const SEED = Number.isFinite(Number(Q.get('seed'))) && Q.get('seed') !== null ? Number(Q.get('seed')) : Math.floor(Math.random() * 1e6)
export const qint = (k: string, lo: number, hi: number) => {
  const v = Number(Q.get(k))
  return Q.get(k) !== null && Number.isInteger(v) && v >= lo && v <= hi ? v : null
}
export const today = () => {
  const q = Q.get('date')
  if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) return new Date(`${q}T12:00:00`)
  return new Date()
}
const qset = (): SetId | null => {
  const s = Q.get('set')
  return s === 'a' || s === 'b' || s === 'c' ? s : null
}

export interface KickInfo {
  /** the count after it */
  n: number
  /** centring, 0 (dead centre) to 1 */
  c: number
  high: boolean
  save: boolean
  /** the flick off the floor that starts a new count */
  flick: boolean
  /** the kick just made became a high kick (a swipe up): the same kick, not a new count */
  up?: boolean
}
export interface GameHooks {
  onReady(): void
  /** the first touch of the visit */
  onFirst?(): void
  /** any press (for the idle line) */
  onTouch?(): void
  onKick?(k: KickInfo): void
  /** a kick at air (no shuttlecock there): how many in a row */
  onAir?(inRow: number): void
  /** it reached the floor: the count lost, kicks at air since the last hit */
  onDrop?(n: number, air: number): void
  /** the bell's kick: 30, 60 or 90 */
  onBell?(n: number): void
  /** a new one tossed in from the left */
  onToss?(): void
  /** the shuttlecock reached the top of its arc (the card's picture is taken then) */
  onApex?(): void
  onTap?(what: 'door' | 'roof'): void
}
export interface GameApi {
  snapshot(): HTMLCanvasElement
  /** portal anchors, CSS px */
  doorAt(): readonly [number, number]
  roofAt(): readonly [number, number]
  /** how many sit on the door frame */
  parked(): number
  dispose(): void
}

interface Layout {
  W: number
  H: number
  k: number
  dpr: number
  /** scene px from the screen's left / top edge to the scene's x = 0 / y = 0 */
  ox: number
  oy: number
  RW: number
  RH: number
}
export function layoutFor(W: number, H: number): Layout {
  const dpr = Math.min(window.devicePixelRatio || 1, SHOT ? 8 : 2)
  // scaled by height (capped at 1.6) and centred; never so narrow that the door leaves a phone. Extra height goes to
  // the wall above, so the floor stays at the bottom with the pills
  if (SHOT === 'og') {
    // the link card: closer in (scene y 280..720), the shuttlecock at about two thirds across, right of the title
    const k = H / 440
    return { W, H, k, dpr, ox: (W * 0.66) / k - 250, oy: H / k - 720, RW: W / k, RH: H / k }
  }
  const k = Math.min(H / 844, 1.6, W / 376)
  const ox = (W / k - 390) / 2
  // the camera looks CAM px lower than the scene's 0..844 (the lead's gate: the play arc through the middle of the
  // screen; the top of the wall crops out, the floor shows more)
  const oy = H / k - 844 - CAM
  return { W, H, k, dpr, ox, oy, RW: W / k, RH: H / k }
}
/** a scene point on screen (CSS px), for the interface laid over the scene */
export function sceneToScreen(x: number, y: number): [number, number] {
  const L = layoutFor(innerWidth, innerHeight)
  return [(x + L.ox) * L.k, (y + L.oy) * L.k]
}

type Mode = 'air' | 'floor' | 'park'
interface Parked {
  x: number
  set: SetId
  /** the wobble from a tap (ms), or -1 */
  wob: number
}
interface Mote {
  x: number
  y: number
  vx: number
  vy: number
  r: number
}

const DEG = Math.PI / 180
/** scene px the view is moved down by: the floor line (y 700) shows at 608, a centre kick's apex (y 382) at 290 */
export const CAM = 92
/** a parked shuttlecock's base centre: sitting on the ledge (half the base's 7 px, scaled) */
const PARK_SIT = PARK_Y - 3.5 * SCALE
/** where it lies at load (the hint sits on the dado above it, between the radiator and the door) */
export const REST_X = 226

/** `plate` is the class plate's text in the visitor's language */
export function startGame(host: HTMLElement, hooks: GameHooks, plate = '三年二班'): GameApi {
  const mkCanvas = (alpha = true) => {
    const c = document.createElement('canvas')
    c.style.position = 'fixed'
    c.style.left = '0'
    c.style.top = '0'
    host.appendChild(c)
    return { c, g: c.getContext('2d', { alpha })! }
  }
  const base = mkCanvas(false)
  const live = mkCanvas()
  live.c.style.touchAction = 'none'
  let L = layoutFor(innerWidth, innerHeight)

  const ny = isNewYear(today())
  // ---------------------------------------------------------------- state
  let set: SetId = ny ? 'ny' : qset() ?? 'a'
  const b: Body = { x: REST_X, y: FLOOR, vx: 0, vy: 0, th: LIE, walled: true }
  let mode: Mode = 'floor'
  /** game clock (ms), advanced by the loop and by the stills' scripts */
  let now = 0
  let acc = 0
  let count = qint('count', 0, 999) ?? 0
  /** when it landed (ms), the angle it tips from, the side it tips to */
  let lieAt = -1e9
  let lieFrom = LIE
  let lieTo = LIE
  let shoe: { x: number; y: number; at: number; flip: boolean } | null = null
  let motes: (Mote & { at: number })[] = []
  let parked: Parked[] = []
  let park: { x0: number; y0: number; x1: number; at: number } | null = null
  let tossAt: number | null = null
  let bellUntil = -1
  let bells = 0
  let lastTap = -1e9
  let airInRow = 0
  let airSinceHit = 0
  /** the press that may become a high kick */
  let swipe: { id: number; x: number; y: number; at: number; ok: boolean } | null = null
  let prevVy = 0
  let omega = 0
  let first = true
  let freeze = !!SHOT
  let lastSnap: HTMLCanvasElement | null = null
  let snapNext = false
  let apexPending = false
  const frameMs: number[] = []

  // ---------------------------------------------------------------- sprites
  let S = 1
  const feathers = new Map<SetId, Spr>()
  let baseSpr: Spr
  let shoeSpr: Spr
  let bellSpr: Spr
  let mote: Spr
  const featherSpr = (s: SetId) => {
    let f = feathers.get(s)
    if (!f) feathers.set(s, (f = bakeFeathers(S, s, SEED % 97)))
    return f
  }
  function bake() {
    // the shuttlecock is drawn rotated: bake it finer than the screen
    S = Math.max(3, L.dpr * L.k * SCALE * 1.25)
    feathers.clear()
    baseSpr = bakeBase(S)
    shoeSpr = bakeShoe(Math.max(2, L.dpr * L.k) * SCALE)
    bellSpr = bakeBell(Math.max(2, L.dpr * L.k))
    mote = bakeMote(Math.max(2, L.dpr * L.k))
  }
  function setT(g: CanvasRenderingContext2D) {
    const s = L.dpr * L.k
    g.setTransform(s, 0, 0, s, L.ox * s, L.oy * s)
  }
  function drawBase() {
    const g = base.g
    setT(g)
    drawScene(g, -L.ox, L.RW - L.ox, L.RH - L.oy, -L.oy, plate)
  }
  function resize() {
    L = layoutFor(innerWidth, innerHeight)
    for (const c of [base.c, live.c]) {
      c.width = Math.round(L.W * L.dpr)
      c.height = Math.round(L.H * L.dpr)
      c.style.width = `${L.W}px`
      c.style.height = `${L.H}px`
    }
    bake()
    drawBase()
    draw()
  }

  // ---------------------------------------------------------------- drawing
  /** one shuttlecock: base at (x, y), angle th, the feathers sheared by `shear` (rad) and drooped by `droop` (rad) */
  function drawShuttle(g: CanvasRenderingContext2D, s: SetId, x: number, y: number, th: number, shear: number, droop: number, fan = 1) {
    g.save()
    g.translate(x, y)
    g.rotate(th)
    g.scale(SCALE, SCALE)
    // the feathers first, behind the base and the quill
    g.save()
    g.translate(0, ROOT_Y)
    if (droop) g.rotate(droop)
    if (shear) g.transform(1, 0, Math.tan(shear), 1, 0, 0)
    // lying on its side the fan is seen more edge-on: narrower
    if (fan !== 1) g.scale(fan, 1)
    put(g, featherSpr(s), 0, 0)
    g.restore()
    put(g, baseSpr, 0, 0)
    g.restore()
  }
  function drawShadow(g: CanvasRenderingContext2D, x: number, y: number) {
    const sh = shadowOf(y)
    const r = (sh.w * SCALE) / 2
    const gr = g.createRadialGradient(x, 752, 0, x, 752, r)
    gr.addColorStop(0, `rgba(30,28,24,${sh.a})`)
    gr.addColorStop(0.6, `rgba(30,28,24,${sh.a * 0.6})`)
    gr.addColorStop(1, 'rgba(30,28,24,0)')
    g.fillStyle = gr
    g.save()
    g.translate(x, 752)
    g.scale(1, 0.24)
    g.translate(-x, -752)
    g.beginPath()
    g.arc(x, 752, r, 0, Math.PI * 2)
    g.fill()
    g.restore()
  }
  /** the shoe: 140 ms, swinging up through 35° about its heel, its forefoot's top at (x, y) at the middle of the swing */
  function drawShoe(g: CanvasRenderingContext2D) {
    if (!shoe) return
    const u = clamp((now - shoe.at) / SHOE_MS, 0, 1)
    const a = (-20 + 35 * (1 - (1 - u) * (1 - u))) * DEG
    g.save()
    g.globalAlpha = u < 0.75 ? 1 : 1 - (u - 0.75) / 0.25
    g.translate(shoe.x, shoe.y)
    g.scale(shoe.flip ? -SCALE : SCALE, SCALE)
    // rotate about the heel (sprite x −30, y 6 from the forefoot's top)
    g.translate(-30, 6)
    g.rotate(-a)
    g.translate(30, -6)
    put(g, shoeSpr, 0, 0)
    g.restore()
  }
  function drawBell(g: CanvasRenderingContext2D) {
    const ring = now < bellUntil && !REDUCED
    const dx = ring ? Math.sin(now * 0.16) * 2 : 0
    const dy = ring ? Math.cos(now * 0.21) * 0.8 : 0
    put(g, bellSpr, BELL.x + dx, BELL.y + dy)
    if (now < bellUntil) {
      // the ring, as two short arcs either side
      g.strokeStyle = 'rgba(70,70,64,0.55)'
      g.lineWidth = 1.2
      g.lineCap = 'round'
      const ph = (now % 240) / 240
      for (const sd of [-1, 1]) {
        g.beginPath()
        g.arc(BELL.x, BELL.y, 22 + ph * 6, sd < 0 ? Math.PI * 0.8 : -Math.PI * 0.2, sd < 0 ? Math.PI * 1.2 : Math.PI * 0.2)
        g.stroke()
      }
    }
  }
  /** feathers lean away from the direction of travel (up to 12°) and lag the turn */
  function shearNow() {
    if (REDUCED || mode !== 'air') return 0
    const perp = b.vx * Math.cos(b.th) + b.vy * Math.sin(b.th)
    return clamp(perp / 700 - omega * 0.03, -1, 1) * 12 * DEG
  }
  /** on the floor the feathers droop by 8°, with one bounce as it lands */
  function droopNow() {
    if (mode !== 'floor') return 0
    const t = (now - lieAt) / 1000
    const side = Math.sign(lieTo) || 1
    if (t > 0.6 || REDUCED) return side * 8 * DEG
    const bounce = 1 - Math.exp(-t * 9) * Math.cos(t * 26)
    return side * 8 * DEG * bounce
  }
  /** the fan narrows to 78 % as it tips onto its side */
  function fanNow() {
    const u = clamp((now - lieAt) / (LIE_S * 1000), 0, 1)
    return 1 - 0.22 * u
  }
  function lieAngle() {
    const u = clamp((now - lieAt) / (LIE_S * 1000), 0, 1)
    return lieFrom + wrap(lieTo - lieFrom) * (1 - (1 - u) * (1 - u))
  }
  function draw() {
    const g = live.g
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, live.c.width, live.c.height)
    setT(g)
    if (SHOT === 'sets') return drawSets(g)
    drawBell(g)
    for (let i = 0; i < parked.length; i++) {
      const p = parked[i]
      const t = p.wob < 0 ? 1 : (now - p.wob) / 600
      const w = t < 1 && !REDUCED ? Math.sin(t * 22) * (1 - t) * 0.14 : 0
      drawShuttle(g, p.set, p.x, PARK_SIT, w, 0, 0)
    }
    const th = mode === 'floor' ? lieAngle() : b.th
    // between a bell's kick landing on the frame and the next one tossed in, nothing is in play
    const gone = mode === 'floor' && b.y !== FLOOR
    if (mode !== 'park' && !gone) drawShadow(g, b.x, b.y)
    drawShoe(g)
    if (!gone) drawShuttle(g, set, b.x, b.y, th, shearNow(), droopNow(), mode === 'floor' ? fanNow() : 1)
    for (const m of motes) {
      const t = (now - m.at) / 600
      if (t >= 1) continue
      g.globalAlpha = (1 - t) * 0.9
      const r = m.r * (1 + t * 1.4)
      g.drawImage(mote.c, m.x - r, m.y - r, r * 2, r * 2)
    }
    g.globalAlpha = 1
  }
  /** the `sets` test page: the four sets side by side, upright, at 1x and 2x */
  function drawSets(g: CanvasRenderingContext2D) {
    const sets: SetId[] = ['a', 'b', 'c', 'ny']
    // a plain test page: the wall's cream above, the dado's green below
    g.fillStyle = '#E9E3D2'
    g.fillRect(-L.ox, -L.oy, L.RW, 460 + L.oy)
    g.fillStyle = '#5F8E6A'
    g.fillRect(-L.ox, 460, L.RW, L.RH - L.oy - 460)
    sets.forEach((s, i) => {
      const x = 52 + i * 95
      g.save()
      g.translate(x, 330)
      g.scale(1.5, 1.5)
      drawShuttle(g, s, 0, 0, 0, 0, 0)
      g.restore()
      drawShuttle(g, s, x, 560, 0, 0, 0)
    })
  }

  // ---------------------------------------------------------------- the loop: only while something moves
  let raf = 0
  let prevT = 0
  const busy = () =>
    mode !== 'floor' || now - lieAt < 700 || (shoe !== null && now - shoe.at < SHOE_MS) || motes.length > 0 || now < bellUntil || tossAt !== null || parked.some((p) => p.wob >= 0)
  const tick = (t: number) => {
    raf = 0
    const dt = clamp((t - (prevT || t)) / 1000, 0, 0.05)
    prevT = t
    const t0 = performance.now()
    update(dt)
    draw()
    if (snapNext) {
      snapNext = false
      lastSnap = crop()
      hooks.onApex?.()
    }
    frameMs.push(performance.now() - t0)
    if (frameMs.length > 600) frameMs.shift()
    if (busy() && !freeze) raf = requestAnimationFrame(tick)
    else {
      prevT = 0
      draw()
    }
  }
  const wake = () => {
    if (!raf && !freeze) raf = requestAnimationFrame(tick)
  }

  /** advance the game clock by dt seconds */
  function update(dt: number) {
    now += dt * 1000
    if (shoe && now - shoe.at > SHOE_MS) shoe = null
    motes = motes.filter((m) => now - m.at < 600)
    for (const m of motes) {
      m.x += m.vx * dt
      m.y += m.vy * dt
      m.vx *= 1 - 3 * dt
      m.vy = m.vy * (1 - 3 * dt) - 8 * dt
    }
    for (const p of parked) if (p.wob >= 0 && now - p.wob > 600) p.wob = -1
    if (tossAt !== null && now >= tossAt) toss()
    if (mode === 'park' && park) {
      const u = clamp((now - park.at) / (PARK_S * 1000), 0, 1)
      const p = parkArc(park.x0, park.y0, park.x1, PARK_SIT, u)
      const q = parkArc(park.x0, park.y0, park.x1, PARK_SIT, Math.min(1, u + 0.02))
      // base first along the arc, turning over at the top, landing base down
      const tg = u > 0.82 ? 0 : Math.atan2(-(q.x - p.x), q.y - p.y)
      const d = wrap(tg - b.th)
      b.th = wrap(b.th + clamp(d, -14 * dt, 14 * dt))
      b.x = p.x
      b.y = p.y
      if (u >= 1) {
        parked.push({ x: park.x1, set, wob: -1 })
        park = null
        sound.frame()
        // the next one: nothing in the air until it is tossed in
        mode = 'floor'
        b.y = -200
        lieAt = -1e9
      }
      return
    }
    if (mode !== 'air') return
    acc += dt
    while (acc >= DT) {
      acc -= DT
      const th0 = b.th
      prevVy = b.vy
      if (step(b) === 'wall') sound.wall()
      omega = wrap(b.th - th0) / DT
      // the card's picture: the top of the arc, once it has turned over (base down, feathers up)
      if (prevVy < 0 && b.vy >= 0) apexPending = true
      if (apexPending && Math.abs(b.th) < 0.25) {
        apexPending = false
        snapNext = !SHOT
      }
      if (b.y >= FLOOR && b.vy > 0) {
        drop()
        break
      }
    }
  }

  function drop() {
    const n = count
    mode = 'floor'
    acc = 0
    b.y = FLOOR
    lieAt = now
    lieFrom = b.th
    // it tips toward the way it was drifting (or leaning)
    const side = Math.abs(b.vx) > 20 ? Math.sign(b.vx) : Math.sign(b.th) || 1
    lieTo = side * LIE
    b.vx = 0
    b.vy = 0
    b.x = clamp(b.x, 30, 360)
    puff(b.x, FLOOR + 10)
    sound.drop()
    count = 0
    hooks.onDrop?.(n, airSinceHit)
    airSinceHit = 0
  }
  function puff(x: number, y: number) {
    const r = Math.random
    // six motes, spread both ways along the floor and a little up
    for (let i = 0; i < 6; i++) {
      const s = i - 2.5
      motes.push({ x: x + s * 5, y: y - 2, vx: s * 26 + (r() - 0.5) * 16, vy: -(14 + r() * 22), r: 5 + r() * 3, at: now })
    }
  }
  function toss() {
    tossAt = null
    set = ny ? 'ny' : nextSet(set)
    b.x = TOSS.x
    b.y = TOSS.y
    b.vx = TOSS.vx
    b.vy = TOSS.vy
    b.th = Math.PI * 0.75
    b.walled = false
    mode = 'air'
    acc = 0
    hooks.onToss?.()
  }

  // ---------------------------------------------------------------- input
  const toScene = (e: PointerEvent): [number, number] => [e.clientX / L.k - L.ox, e.clientY / L.k - L.oy]
  const toScreen = (x: number, y: number): [number, number] => [(x + L.ox) * L.k, (y + L.oy) * L.k]

  function doKick(x: number, y: number, high: boolean) {
    const save = y >= SAVE_Y && !high
    const k = kick(x, b.x, b.vx)
    if (high) {
      b.vy = -HIGH
      b.vx = 0.3 * b.vx
    } else {
      b.vy = k.vy
      b.vx = k.vx
    }
    b.flip = FLIP_S
    count++
    airInRow = 0
    shoe = { x: b.x, y: b.y + 10 * SCALE, at: now, flip: b.x > 250 }
    if (high) sound.high()
    else sound.kick(count)
    const bell = (BELLS as readonly number[]).indexOf(count)
    hooks.onKick?.({ n: count, c: k.c, high, save, flick: false })
    if (bell >= 0 && bells === bell) {
      bells++
      ring()
      mode = 'park'
      park = { x0: b.x, y0: b.y, x1: PARK_X[bell], at: now }
      tossAt = now + TOSS_AFTER * 1000
      hooks.onBell?.(count)
    }
  }
  function ring() {
    bellUntil = now + 800
    sound.bell()
  }
  function onDown(e: PointerEvent) {
    if (e.button > 0) return
    sound.unlock()
    if (first) {
      first = false
      hooks.onFirst?.()
    }
    hooks.onTouch?.()
    const [x, y] = toScene(e)
    // the door's window: a tap there is not a kick
    if (x >= DOOR_WIN.x0 && x <= DOOR_WIN.x1 && y >= DOOR_WIN.y0 && y <= DOOR_WIN.y1) {
      hooks.onTap?.('door')
      return
    }
    // a shuttlecock on the frame
    for (const p of parked)
      if (Math.hypot(x - p.x, y - (PARK_Y - 27)) < 40) {
        p.wob = now
        hooks.onTap?.('roof')
        wake()
        return
      }
    if (now - lastTap < DEBOUNCE) return
    lastTap = now
    if (mode === 'floor' && b.y === FLOOR) {
      if (now - lieAt < DROP_WAIT) return
      // the flick off the floor: count 1
      mode = 'air'
      b.th = lieAngle()
      b.vy = -FLICK
      b.vx = 0
      b.walled = true
      b.flip = FLIP_S
      count = 1
      airInRow = 0
      shoe = { x: b.x, y: FLOOR + 6, at: now, flip: b.x > 250 }
      sound.kick(1)
      hooks.onKick?.({ n: 1, c: 0, high: false, save: false, flick: true })
      wake()
      return
    }
    if (mode === 'air' && connects(x, b)) {
      swipe = { id: e.pointerId, x, y, at: performance.now(), ok: true }
      doKick(x, b.y, false)
    } else {
      // a kick at air: the shoe at the tap point
      swipe = null
      shoe = { x, y: y + 6, at: now, flip: x > 250 }
      airInRow++
      airSinceHit++
      sound.air()
      hooks.onAir?.(airInRow)
    }
    wake()
  }
  function onMove(e: PointerEvent) {
    if (!swipe || e.pointerId !== swipe.id || !swipe.ok) return
    const [, y] = toScene(e)
    const ms = performance.now() - swipe.at
    if (ms > 150) {
      swipe = null
      return
    }
    // a swipe up within reach while it was in the zone: the kick just made becomes a high one (still one kick)
    if (isSwipe(swipe.y - y, ms) && mode === 'air' && Math.abs(swipe.x - b.x) <= REACH * 1.5) {
      swipe = null
      b.vy = -HIGH
      b.vx = 0.3 * b.vx
      sound.high()
      hooks.onKick?.({ n: count, c: 0, high: true, save: false, flick: false, up: true })
    }
  }
  function onUp() {
    swipe = null
  }
  live.c.addEventListener('pointerdown', onDown)
  live.c.addEventListener('pointermove', onMove)
  live.c.addEventListener('pointerup', onUp)
  live.c.addEventListener('pointercancel', onUp)
  const onResize = () => resize()
  addEventListener('resize', onResize)

  // ---------------------------------------------------------------- stills
  /** run the game clock forward by `s` seconds in 1/120 s steps */
  const run = (s: number) => {
    for (let i = 0; i < Math.round(s * 120); i++) update(DT)
  }
  /** a kick from (x, y) with tap offset dx */
  const kickAt = (x: number, y: number, dx = 0) => {
    mode = 'air'
    b.x = x
    b.y = y
    b.vx = 0
    b.vy = 200
    b.th = 0
    doKick(x + dx, y, false)
  }
  function runShot() {
    switch (SHOT) {
      case 'air':
        // a centre kick from base y 660; 0.08 s later, rising base first, the shoe still showing
        kickAt(190, 660)
        run(0.09)
        break
      case 'top':
        kickAt(180, 650, 8)
        run(0.66)
        break
      case 'zone':
        // the kick that makes the count 12
        count = (qint('count', 1, 999) ?? 12) - 1
        kickAt(190, 650, -6)
        run(0.5)
        while (!(b.vy > 0 && b.y >= 600)) update(DT)
        shoe = null
        break
      case 'drop':
      case 'keepout': {
        const x = SHOT === 'keepout' ? 300 : 150
        kickAt(x, 650, SHOT === 'keepout' ? 0 : -14)
        while (mode === 'air') update(DT)
        b.x = x
        run(0.22)
        break
      }
      case 'frame': {
        count = 29
        kickAt(220, 640, 0)
        run(PARK_S + 0.05)
        // the new one tossed in from the left, 0.32 s in; the bell still shaking
        run(TOSS_AFTER - PARK_S - 0.05 + 0.32)
        bellUntil = now + 300
        break
      }
      case 'high':
        // a swipe-up high kick at its top (the highest the toy goes)
        mode = 'air'
        b.x = 200
        b.y = 650
        b.vx = 0
        b.vy = 200
        b.th = 0
        doKick(200, 650, true)
        run(0.79)
        break
      case 'parked3':
        // all three on the door frame (after 90)
        parked.push({ x: PARK_X[0], set: 'a', wob: -1 }, { x: PARK_X[1], set: 'b', wob: -1 }, { x: PARK_X[2], set: 'c', wob: -1 })
        count = 90
        break
      case 'card':
        count = 11
        kickAt(195, 660, 0)
        run(0.75)
        shoe = null
        break
      case 'og':
        // coming down, feathers up, between the bell and the door
        kickAt(258, 650, 0)
        run(1.2)
        shoe = null
        break
      default:
        break
    }
    draw()
  }

  resize()
  if (SHOT) runShot()

  /** a 190 x 100 scene px picture round the shuttlecock (about the card's own shape, so the slip crops little), from
   *  both layers, with the count written on the wall at its left (the card's picture: the shuttlecock and the count) */
  function crop(): HTMLCanvasElement {
    const w = 250
    const h = 132
    // the shuttlecock right of centre, the count at the left
    const cx = clamp(b.x - 40, w / 2 - 30, 390 - w / 2 + 30)
    // the feathers are above the base once it has turned over
    const cy = clamp((mode === 'floor' ? FLOOR : b.y) - 40, h / 2, 844 - h / 2)
    const s = L.dpr * L.k
    const c = document.createElement('canvas')
    c.width = Math.round(w * s)
    c.height = Math.round(h * s)
    const g = c.getContext('2d')!
    const sx = (cx - w / 2 + L.ox) * s
    const sy = (cy - h / 2 + L.oy) * s
    for (const l of [base, live]) g.drawImage(l.c, sx, sy, w * s, h * s, 0, 0, c.width, c.height)
    if (count > 0) {
      g.setTransform(s, 0, 0, s, 0, 0)
      g.fillStyle = '#2B2A28'
      g.font = '600 34px ui-sans-serif, system-ui, -apple-system, "PingFang SC", "Noto Sans SC", sans-serif'
      g.textBaseline = 'top'
      g.shadowColor = 'rgba(251,248,238,0.8)'
      g.shadowBlur = 4 * s
      g.fillText(String(count), 12, 12)
    }
    return c
  }
  // hooks for the perf script and the stills (no user data)
  ;(window as unknown as { __kick: unknown }).__kick = {
    frameMs,
    state: () => ({ mode, count, x: b.x, y: b.y, vx: b.vx, vy: b.vy, th: b.th, set, parked: parked.length }),
  }
  hooks.onReady()

  return {
    snapshot: () => lastSnap ?? crop(),
    doorAt: () => toScreen(DOOR_WIN.x0 - 4, (DOOR_WIN.y0 + DOOR_WIN.y1) / 2),
    roofAt: () => {
      const p = parked[parked.length - 1]
      return toScreen(p ? p.x : PARK_X[0], PARK_Y + 14)
    },
    parked: () => parked.length,
    dispose() {
      cancelAnimationFrame(raf)
      removeEventListener('resize', onResize)
      live.c.removeEventListener('pointerdown', onDown)
      live.c.removeEventListener('pointermove', onMove)
      live.c.removeEventListener('pointerup', onUp)
      live.c.removeEventListener('pointercancel', onUp)
      host.replaceChildren()
    },
  }
}
