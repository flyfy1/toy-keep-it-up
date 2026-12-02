// Keep It Up: the drawn things that move (spec section 4). The shuttlecock is baked in two halves (the base with its
// quill, and the four feathers) at device resolution times 1.5 and drawn rotated; the feather half is sheared in flight.
// Every feather is curves only: a quadratic shaft, a leaf-shaped vane from two cubics, curved barbs, splits cut along
// a barb's curve, curled down at the root. The shoe, the bell and the dust are small baked sprites too.
import { type SetId, SETS, rng } from './model'

type G = CanvasRenderingContext2D
export interface Spr {
  c: HTMLCanvasElement
  /** scene px */
  w: number
  h: number
  /** the sprite's origin (scene px from its top left) */
  ox: number
  oy: number
}
const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.ceil(w))
  c.height = Math.max(1, Math.ceil(h))
  return c
}
/** a sprite of size w x h scene px, origin (ox, oy), drawn at S device px per scene px */
function sprite(S: number, w: number, h: number, ox: number, oy: number, draw: (g: G) => void): Spr {
  const c = canvas(w * S, h * S)
  const g = c.getContext('2d')!
  g.setTransform(S, 0, 0, S, ox * S, oy * S)
  draw(g)
  return { c, w, h, ox, oy }
}
export const put = (g: G, s: Spr, x: number, y: number) => g.drawImage(s.c, x - s.ox, y - s.oy, s.w, s.h)

// ------------------------------------------------------------------------------------------------ colour
const hex = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
const rgb = (c: number[], a = 1) => `rgba(${c.map((v) => Math.round(Math.max(0, Math.min(255, v)))).join(',')},${a})`
/** toward white by k (0..1) */
const lighten = (h: string, k: number, a = 1) => rgb(hex(h).map((v) => v + (255 - v) * k), a)
/** toward black by k */
const shade = (h: string, k: number, a = 1) => rgb(hex(h).map((v) => v * (1 - k)), a)
/** a pale feather needs a darker outline and band than a dyed one */
const pale = (h: string) => hex(h).reduce((a, b) => a + b, 0) > 600

// ------------------------------------------------------------------------------------------------ the shuttlecock
/** the base: two washers in red cloth, 24 x 7, centred on (0, 0) */
export const BASE_W = 24
export const BASE_H = 7
/** the quill's top (the feathers' root), from the base's centre */
export const ROOT_Y = -11
/** feather length from the root */
export const FEATHER_L = 52
/** the fan's angles (degrees from straight up), drawn back to front */
const FAN = [-25, 25, -8.5, 8.5]
/** which colour of the set each fan position takes (so the two front feathers differ) */
const FAN_COL = [0, 2, 1, 3]

interface Pt {
  x: number
  y: number
}
const qAt = (a: Pt, c: Pt, b: Pt, t: number): Pt => ({ x: (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * c.x + t * t * b.x, y: (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * c.y + t * t * b.y })
const qTan = (a: Pt, c: Pt, b: Pt, t: number): Pt => {
  const x = 2 * (1 - t) * (c.x - a.x) + 2 * t * (b.x - c.x)
  const y = 2 * (1 - t) * (c.y - a.y) + 2 * t * (b.y - c.y)
  const l = Math.hypot(x, y) || 1
  return { x: x / l, y: y / l }
}
/** the part of a quadratic between t0 and t1, as a quadratic (de Casteljau) */
function qSub(a: Pt, c: Pt, b: Pt, t0: number, t1: number): [Pt, Pt, Pt] {
  const p0 = qAt(a, c, b, t0)
  const p2 = qAt(a, c, b, t1)
  // the control point: the tangent lines at t0 and t1 meet there
  const d0 = { x: 2 * (1 - t0) * (c.x - a.x) + 2 * t0 * (b.x - c.x), y: 2 * (1 - t0) * (c.y - a.y) + 2 * t0 * (b.y - c.y) }
  const k = (t1 - t0) / 2
  return [p0, { x: p0.x + d0.x * k, y: p0.y + d0.y * k }, p2]
}

/**
 * One feather in its own frame: the root at (0, 0), pointing up (−y), `bend` > 0 curving to the right (outward for a
 * feather on the right of the fan). Drawn into `g`, which must be its own layer (the splits are cut with
 * destination-out).
 */
function feather(g: G, col: string, bend: number, L: number, r: () => number, greyTip: boolean) {
  const P0 = { x: 0, y: 0 }
  const P1 = { x: bend * 0.15, y: -0.58 * L }
  const P2 = { x: bend, y: -L }
  const at = (t: number) => qAt(P0, P1, P2, t)
  const tan = (t: number) => qTan(P0, P1, P2, t)
  // the vane: two cubics from where it starts on the shaft to a rounded tip just past the shaft's end, widest (9 px
  // overall) at 60 % of the length. The outer side (the side the shaft bends to) is a little wider.
  const s = at(0.1)
  const tip = { x: bend * 1.04, y: -L - 2.2 }
  const side = Math.sign(bend) || 1
  const wOut = 4.6
  const wIn = 3.8
  const n60 = (() => {
    const tg = tan(0.6)
    return { x: -tg.y, y: tg.x } // the normal to the right of travel up the shaft
  })()
  const m60 = at(0.6)
  const right = side > 0 ? wOut : wIn
  const left = side > 0 ? wIn : wOut
  const vane = new Path2D()
  vane.moveTo(s.x, s.y)
  // right side: out to the widest point's level, then round into the tip
  vane.bezierCurveTo(s.x + right * 0.95, s.y - 0.16 * L, m60.x + n60.x * right * 1.25 + 0.6, m60.y + n60.y * right * 1.25 - 0.06 * L, tip.x + right * 0.55, tip.y + 2.4)
  vane.bezierCurveTo(tip.x + right * 0.3, tip.y + 0.4, tip.x + 0.8, tip.y - 0.6, tip.x, tip.y)
  // left side, back down
  vane.bezierCurveTo(tip.x - 0.8, tip.y - 0.6, tip.x - left * 0.3, tip.y + 0.4, tip.x - left * 0.55, tip.y + 2.4)
  vane.bezierCurveTo(m60.x - n60.x * left * 1.25 - 0.6, m60.y - n60.y * left * 1.25 - 0.06 * L, s.x - left * 0.95, s.y - 0.16 * L, s.x, s.y)
  vane.closePath()

  // fill: the colour at the base, 25 % lighter at the tip (grey tips for set C)
  const gr = g.createLinearGradient(0, s.y, P2.x, P2.y)
  gr.addColorStop(0, shade(col, 0.08))
  gr.addColorStop(0.45, col)
  gr.addColorStop(1, greyTip ? '#9A978F' : lighten(col, 0.25))
  g.fillStyle = gr
  g.fill(vane)

  g.save()
  g.clip(vane)
  // a soft sheen along one half (the light is from the left), following the shaft's curve
  g.lineCap = 'round'
  g.strokeStyle = 'rgba(255,255,255,0.22)'
  g.lineWidth = 2.2
  g.beginPath()
  const o = -1.9
  const a0 = at(0.22)
  const a1 = at(0.86)
  g.moveTo(a0.x + o, a0.y)
  g.quadraticCurveTo(P1.x + o, P1.y + 0.1 * L, a1.x + o, a1.y)
  g.stroke()
  g.strokeStyle = 'rgba(255,255,255,0.12)'
  g.lineWidth = 4.5
  g.stroke()
  // the barbs: 13 per side, each a short curve leaving the shaft at 40° and bending toward the tip
  g.strokeStyle = pale(col) ? 'rgba(60,50,40,0.17)' : 'rgba(0,0,0,0.14)'
  g.lineWidth = 0.6
  const barbs = 13
  for (const sd of [-1, 1]) {
    for (let i = 0; i < barbs; i++) {
      const t = 0.12 + (i + 0.3 * r()) * (0.84 / barbs)
      const p = at(t)
      const tg = tan(t)
      const nx = -tg.y * sd
      const ny = tg.x * sd
      // 40° off the shaft toward the tip
      const c40 = Math.cos((40 * Math.PI) / 180)
      const s40 = Math.sin((40 * Math.PI) / 180)
      const len = 7.5
      const dx = tg.x * c40 + nx * s40
      const dy = tg.y * c40 + ny * s40
      const end = { x: p.x + dx * len + tg.x * 2.2, y: p.y + dy * len + tg.y * 2.2 }
      const ctl = { x: p.x + dx * len * 0.55, y: p.y + dy * len * 0.55 }
      g.beginPath()
      g.moveTo(p.x, p.y)
      g.quadraticCurveTo(ctl.x, ctl.y, end.x, end.y)
      g.stroke()
      // and a lit barb beside it, toward the tip, so the vane has grain
      const lx = tg.x * 0.9
      const ly = tg.y * 0.9
      const keep: string | CanvasGradient | CanvasPattern = g.strokeStyle
      g.strokeStyle = 'rgba(255,255,255,0.13)'
      g.lineWidth = 0.5
      g.beginPath()
      g.moveTo(p.x + lx, p.y + ly)
      g.quadraticCurveTo(ctl.x + lx, ctl.y + ly, end.x + lx, end.y + ly)
      g.stroke()
      g.strokeStyle = keep
      g.lineWidth = 0.6
    }
  }
  // the darker band along the shaft, 1.5 px
  g.strokeStyle = shade(col, pale(col) ? 0.22 : 0.3, 0.75)
  g.lineWidth = 1.5
  g.beginPath()
  g.moveTo(P0.x, P0.y)
  g.quadraticCurveTo(P1.x, P1.y, P2.x, P2.y)
  g.stroke()
  g.restore()

  // the splits: thin wedges cut from the vane's edge along a barb's curve
  g.save()
  g.globalCompositeOperation = 'destination-out'
  g.fillStyle = '#000'
  const splits = 3
  for (let k = 0; k < splits; k++) {
    const sd = k % 2 === 0 ? side : -side
    const t = 0.3 + k * 0.17 + r() * 0.06
    const p = at(t)
    const tg = tan(t)
    const nx = -tg.y * sd
    const ny = tg.x * sd
    const c40 = Math.cos((40 * Math.PI) / 180)
    const s40 = Math.sin((40 * Math.PI) / 180)
    const dx = tg.x * c40 + nx * s40
    const dy = tg.y * c40 + ny * s40
    // the wedge's point is 1.1 px off the shaft; it widens to 1.7 px at the edge, 8 px out
    const inner = { x: p.x + nx * 1.1 + tg.x * 0.5, y: p.y + ny * 1.1 + tg.y * 0.5 }
    const outA = { x: p.x + dx * 8.5 + tg.x * 2.2, y: p.y + dy * 8.5 + tg.y * 2.2 }
    const outB = { x: outA.x + tg.x * 2.5, y: outA.y + tg.y * 2.5 }
    const mid = { x: p.x + dx * 4.4, y: p.y + dy * 4.4 }
    g.beginPath()
    g.moveTo(inner.x, inner.y)
    g.quadraticCurveTo(mid.x, mid.y, outA.x, outA.y)
    g.quadraticCurveTo((outA.x + outB.x) / 2 + nx * 0.5, (outA.y + outB.y) / 2 + ny * 0.5, outB.x, outB.y)
    g.quadraticCurveTo(mid.x + tg.x * 0.9, mid.y + tg.y * 0.9, inner.x, inner.y)
    g.fill()
  }
  g.restore()

  // a faint edge so a pale feather holds its shape on the cream wall
  g.save()
  g.strokeStyle = pale(col) ? 'rgba(90,80,64,0.28)' : shade(col, 0.35, 0.35)
  g.lineWidth = 0.5
  g.globalCompositeOperation = 'source-atop'
  g.stroke(vane)
  g.restore()

  // the fluff at the vane's foot: loose barbs in the feather's colour, curling out past the vane
  g.lineCap = 'round'
  g.lineWidth = 0.5
  g.strokeStyle = lighten(col, 0.15, 0.5)
  g.lineWidth = 0.4
  for (let i = 0; i < 6; i++) {
    const sd = i % 2 === 0 ? -1 : 1
    const t = 0.06 + (i / 6) * 0.12
    const p = at(t)
    const len = 3.2 + r() * 1.6
    g.beginPath()
    g.moveTo(p.x, p.y)
    g.bezierCurveTo(p.x + sd * len * 0.5, p.y - len * 0.35, p.x + sd * len * 0.95, p.y - len * 0.45, p.x + sd * len, p.y - len * 0.15 + r())
    g.stroke()
  }

  // the shaft: one quadratic, 1.2 px tapering to a hair, ivory, in four pieces of falling width
  g.strokeStyle = '#F3EDE0'
  const pieces = 4
  for (let i = 0; i < pieces; i++) {
    const [a, c, b] = qSub(P0, P1, P2, i / pieces, (i + 1) / pieces)
    g.lineWidth = 1.2 - (i / pieces) * 0.85
    g.beginPath()
    g.moveTo(a.x, a.y)
    g.quadraticCurveTo(c.x, c.y, b.x, b.y)
    g.stroke()
  }
  // the shaft's shadow side, so it reads on a pale vane
  g.strokeStyle = 'rgba(70,56,40,0.25)'
  g.lineWidth = 0.4
  g.beginPath()
  g.moveTo(P0.x + 0.55, P0.y)
  g.quadraticCurveTo(P1.x + 0.55, P1.y, P2.x + 0.3, P2.y + 3)
  g.stroke()

  // the down at the root: six short curled hairs, white, 30 % alpha
  g.strokeStyle = 'rgba(255,255,255,0.3)'
  g.lineWidth = 0.45
  for (let i = 0; i < 6; i++) {
    const sd = i % 2 === 0 ? -1 : 1
    const y0 = -0.5 - i * 0.9
    const len = 1.6 + r() * 1.4
    g.beginPath()
    g.moveTo(0, y0)
    g.bezierCurveTo(sd * len * 0.6, y0 - 1.2, sd * len, y0 - 0.2, sd * len * 0.8, y0 + 1.6)
    g.stroke()
  }
}

/** the four feathers, root at the sprite's origin; set C's are longer and narrower goose feathers with grey tips */
export function bakeFeathers(S: number, set: SetId, seed = 7): Spr {
  const cols = SETS[set]
  const L = set === 'c' ? FEATHER_L + 4 : FEATHER_L
  const W = 70
  const H = L + 10
  return sprite(S, W, H, W / 2, H - 4, (g) => {
    const r = rng(seed * 31 + 5)
    for (let i = 0; i < FAN.length; i++) {
      const a = (FAN[i] * Math.PI) / 180
      const layer = canvas(W * S, H * S)
      const lg = layer.getContext('2d')!
      lg.setTransform(S, 0, 0, S, (W / 2) * S, (H - 4) * S)
      lg.rotate(a)
      const bend = (FAN[i] < 0 ? -1 : 1) * (Math.abs(FAN[i]) > 15 ? 5.5 : 3)
      feather(lg, cols[FAN_COL[i]], bend, L - (Math.abs(FAN[i]) > 15 ? 3 : 0), r, set === 'c')
      g.save()
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.drawImage(layer, 0, 0)
      g.restore()
    }
  })
}

/** the base and the quill: two steel washers in red cloth with white stitches, the cloth's frayed edge round the
 *  quill. The origin is the base's centre; the quill's top is at ROOT_Y. */
export function bakeBase(S: number, seed = 7): Spr {
  const W = 34
  const H = 26
  return sprite(S, W, H, W / 2, H - 8, (g) => {
    const r = rng(seed * 17 + 3)
    const hw = BASE_W / 2
    const hh = BASE_H / 2
    // a flat disc: the cloth covers the top and the sides down to a stitched hem; under the hem the two washers'
    // steel edges show, then the plain dark underside
    const hem = -0.2
    // the plain dark underside
    g.fillStyle = '#231A17'
    g.beginPath()
    g.ellipse(0, hh + 0.4, hw - 1.8, 0.9, 0, 0, Math.PI * 2)
    g.fill()
    // the two washers: stacked steel bands, each with a lit top edge and a dark seam between
    const band = (y0: number, h: number, light: string, dark: string) => {
      const bg = g.createLinearGradient(0, y0, 0, y0 + h)
      bg.addColorStop(0, light)
      bg.addColorStop(1, dark)
      g.fillStyle = bg
      g.beginPath()
      g.roundRect(-hw + 0.9, y0, BASE_W - 1.8, h, h / 2)
      g.fill()
      g.strokeStyle = 'rgba(245,245,240,0.7)'
      g.lineWidth = 0.35
      g.beginPath()
      g.moveTo(-hw + 2.2, y0 + 0.25)
      g.quadraticCurveTo(-4, y0 + 0.05, 3, y0 + 0.25)
      g.stroke()
    }
    band(hem + 0.1, 1.75, '#C4C4BE', '#6A6A65')
    band(hem + 1.95, 1.75, '#B4B4AE', '#5A5A55')
    // the seam between the two washers
    g.strokeStyle = 'rgba(30,30,28,0.7)'
    g.lineWidth = 0.35
    g.beginPath()
    g.moveTo(-hw + 1.4, hem + 1.9)
    g.quadraticCurveTo(0, hem + 2.05, hw - 1.4, hem + 1.9)
    g.stroke()
    // the cloth: a low dome over the washers, gathered into a short pucker round the quill
    const cloth = new Path2D()
    cloth.moveTo(-hw, hem)
    cloth.bezierCurveTo(-hw - 0.4, -1.4, -hw + 1.2, -hh + 0.3, -hw + 4.5, -hh + 0.1)
    cloth.bezierCurveTo(-6, -hh - 0.3, -4, -hh - 0.4, -3.1, -hh - 0.7)
    // the pucker
    cloth.bezierCurveTo(-2.6, -hh - 1.3, -2.5, -hh - 1.9, -2.2, -hh - 2.3)
    cloth.quadraticCurveTo(0, -hh - 2.7, 2.2, -hh - 2.3)
    cloth.bezierCurveTo(2.5, -hh - 1.9, 2.6, -hh - 1.3, 3.1, -hh - 0.7)
    cloth.bezierCurveTo(4, -hh - 0.4, 6, -hh - 0.3, hw - 4.5, -hh + 0.1)
    cloth.bezierCurveTo(hw - 1.2, -hh + 0.3, hw + 0.4, -1.4, hw, hem)
    // the hem, a slight smile
    cloth.quadraticCurveTo(0, hem + 1.1, -hw, hem)
    cloth.closePath()
    const cg = g.createLinearGradient(-hw, -hh, hw * 0.6, hh)
    cg.addColorStop(0, '#D23E2F')
    cg.addColorStop(0.45, '#B5281C')
    cg.addColorStop(1, '#7E1A12')
    g.fillStyle = cg
    g.fill(cloth)
    g.save()
    g.clip(cloth)
    // folds radiating from the pucker to the hem
    g.lineWidth = 0.45
    for (const x of [-9, -5.5, -2, 2, 5.5, 9]) {
      g.strokeStyle = 'rgba(70,8,4,0.4)'
      g.beginPath()
      g.moveTo(x * 0.22, -hh - 1.6)
      g.quadraticCurveTo(x * 0.75, -hh + 0.6, x * 1.12, hem + 0.6)
      g.stroke()
      g.strokeStyle = 'rgba(255,170,150,0.18)'
      g.beginPath()
      g.moveTo(x * 0.22 - 0.5, -hh - 1.6)
      g.quadraticCurveTo(x * 0.75 - 0.5, -hh + 0.6, x * 1.12 - 0.5, hem + 0.6)
      g.stroke()
    }
    // light from the left on the dome
    const lg = g.createRadialGradient(-6, -2.5, 0.5, -6, -2.5, 8)
    lg.addColorStop(0, 'rgba(255,200,180,0.35)')
    lg.addColorStop(1, 'rgba(255,200,180,0)')
    g.fillStyle = lg
    g.fillRect(-hw, -hh - 3, BASE_W, BASE_H + 3)
    // the hem's turned edge
    g.strokeStyle = 'rgba(60,6,2,0.5)'
    g.lineWidth = 0.6
    g.beginPath()
    g.moveTo(-hw, hem - 0.2)
    g.quadraticCurveTo(0, hem + 0.9, hw, hem - 0.2)
    g.stroke()
    g.restore()
    // a row of white stitches just above the hem
    g.strokeStyle = 'rgba(250,246,236,0.95)'
    g.lineWidth = 0.6
    g.lineCap = 'round'
    for (let i = 0; i < 10; i++) {
      const x = -hw + 2.2 + i * ((BASE_W - 4.4) / 9)
      const y = hem - 1.2 + 0.55 * (1 - (x / hw) ** 2)
      g.beginPath()
      g.moveTo(x - 0.6, y)
      g.quadraticCurveTo(x, y - 0.2, x + 0.6, y)
      g.stroke()
    }
    // the quill: a short white tube with a lip, rising out of the pucker
    const qy0 = -hh - 2.2
    g.fillStyle = '#F2EEE4'
    g.beginPath()
    g.moveTo(-2.3, qy0)
    g.quadraticCurveTo(-2.1, (qy0 + ROOT_Y) / 2, -2.0, ROOT_Y + 0.6)
    g.lineTo(2.0, ROOT_Y + 0.6)
    g.quadraticCurveTo(2.1, (qy0 + ROOT_Y) / 2, 2.3, qy0)
    g.closePath()
    g.fill()
    g.fillStyle = 'rgba(120,110,95,0.35)'
    g.beginPath()
    g.moveTo(0.9, qy0)
    g.quadraticCurveTo(1.2, (qy0 + ROOT_Y) / 2, 1.1, ROOT_Y + 0.6)
    g.lineTo(2.0, ROOT_Y + 0.6)
    g.quadraticCurveTo(2.1, (qy0 + ROOT_Y) / 2, 2.3, qy0)
    g.closePath()
    g.fill()
    g.fillStyle = '#FBF8F0'
    g.beginPath()
    g.ellipse(0, ROOT_Y + 0.6, 2.4, 0.8, 0, 0, Math.PI * 2)
    g.fill()
    // the cloth's frayed edge round the quill's foot: loose threads, curled
    g.strokeStyle = '#C23426'
    g.lineWidth = 0.55
    for (let i = 0; i < 9; i++) {
      const x = -3 + i * 0.75
      const len = 1.6 + r() * 1.8
      const lean = (x / 3) * 1.4 + (r() - 0.5)
      g.beginPath()
      g.moveTo(x, qy0 + 0.6)
      g.quadraticCurveTo(x + lean * 0.3, qy0 - len * 0.6, x + lean, qy0 - len)
      g.stroke()
    }
  })
}

// ------------------------------------------------------------------------------------------------ the shoe
/** the padded corduroy cotton shoe, 54 long, toe to the right; origin at the top of the forefoot (where it meets the
 *  shuttlecock). Black corduroy upper with fine ribs, a white stitched cloth sole 5 px thick, a round toe, a dark
 *  empty opening at the ankle. */
export const SHOE_PIVOT = { x: -30, y: 6 }
export function bakeShoe(S: number): Spr {
  const W = 66
  const H = 42
  return sprite(S, W, H, 40, 20, (g) => {
    // in sprite coords: the sole runs from x −36 (heel) to 18 (toe), its bottom at y 18
    const heel = -36
    const toe = 18
    const soleTop = 13
    const soleBot = 18
    // the sole: layered white cloth, rounded at both ends, the toe tipped up a little
    const sole = new Path2D()
    sole.moveTo(heel + 3, soleTop)
    sole.lineTo(toe - 6, soleTop - 0.6)
    sole.bezierCurveTo(toe - 1, soleTop - 1.2, toe + 1.6, soleTop - 0.2, toe + 1.4, soleTop + 2.2)
    sole.bezierCurveTo(toe + 1.2, soleBot - 0.6, toe - 2.4, soleBot, toe - 6, soleBot)
    sole.lineTo(heel + 3, soleBot)
    sole.bezierCurveTo(heel - 0.4, soleBot, heel - 1, soleTop + 0.4, heel + 3, soleTop)
    sole.closePath()
    g.fillStyle = '#F1ECE0'
    g.fill(sole)
    g.save()
    g.clip(sole)
    g.fillStyle = 'rgba(120,105,85,0.22)'
    g.fillRect(heel - 2, soleBot - 1.4, 60, 2)
    // layers of the cloth sole
    g.strokeStyle = 'rgba(150,135,110,0.35)'
    g.lineWidth = 0.4
    for (const y of [soleTop + 1.6, soleTop + 3.2]) {
      g.beginPath()
      g.moveTo(heel, y)
      g.quadraticCurveTo((heel + toe) / 2, y + 0.3, toe + 2, y - 0.2)
      g.stroke()
    }
    // the stitches: short dark ticks along the side
    g.strokeStyle = 'rgba(70,55,40,0.7)'
    g.lineWidth = 0.6
    for (let x = heel + 3; x < toe - 2; x += 2.6) {
      g.beginPath()
      g.moveTo(x, soleTop + 2.5)
      g.lineTo(x + 0.9, soleTop + 2.5)
      g.stroke()
    }
    g.restore()
    // the upper: padded, rounded, with a round toe and a high back
    const up = new Path2D()
    up.moveTo(heel + 1.5, soleTop + 0.2)
    // a high padded back up to the ankle collar
    up.bezierCurveTo(heel - 2.6, soleTop - 9, heel - 1.4, -14, heel + 3, -15.5)
    up.bezierCurveTo(heel + 8, -17, heel + 15, -16.5, heel + 18.5, -14)
    // over the puffed instep to the round toe
    up.bezierCurveTo(heel + 24, -9.5, -6, -5.5, 4, -2.6)
    up.bezierCurveTo(13, -0.4, toe + 2, 4, toe, soleTop - 0.8)
    up.lineTo(heel + 1.5, soleTop + 0.2)
    up.closePath()
    const ug = g.createLinearGradient(0, -17, 0, soleTop)
    ug.addColorStop(0, '#3A3836')
    ug.addColorStop(0.55, '#232220')
    ug.addColorStop(1, '#151413')
    g.fillStyle = ug
    g.fill(up)
    g.save()
    g.clip(up)
    // corduroy: fine vertical ribs, each a light and a dark hairline
    for (let x = heel - 2; x < toe + 3; x += 1.5) {
      g.strokeStyle = 'rgba(255,255,255,0.13)'
      g.lineWidth = 0.55
      g.beginPath()
      g.moveTo(x, -18)
      g.lineTo(x + 0.4, soleTop + 1)
      g.stroke()
      g.strokeStyle = 'rgba(0,0,0,0.35)'
      g.lineWidth = 0.4
      g.beginPath()
      g.moveTo(x + 0.75, -18)
      g.lineTo(x + 1.15, soleTop + 1)
      g.stroke()
    }
    // light from the left on the padding
    const lg = g.createRadialGradient(heel + 20, -6, 1, heel + 20, -6, 26)
    lg.addColorStop(0, 'rgba(255,255,255,0.10)')
    lg.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = lg
    g.fillRect(heel - 2, -18, 60, 34)
    // the toe cap's seam and the padding's quilted seam
    g.strokeStyle = 'rgba(0,0,0,0.55)'
    g.lineWidth = 0.7
    g.beginPath()
    g.moveTo(-3, -1.8)
    g.bezierCurveTo(-5, 3, -4, 8.5, -1, soleTop)
    g.stroke()
    g.strokeStyle = 'rgba(255,255,255,0.16)'
    g.lineWidth = 0.4
    g.beginPath()
    g.moveTo(-2.4, -1.6)
    g.bezierCurveTo(-4.4, 3, -3.4, 8.5, -0.4, soleTop)
    g.stroke()
    g.restore()
    // the ankle opening: dark and empty, a soft rim of binding
    g.fillStyle = '#0B0A0A'
    g.beginPath()
    g.ellipse(heel + 11, -15.4, 7.8, 2.1, -0.04, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = '#4A4744'
    g.lineWidth = 0.9
    g.beginPath()
    g.ellipse(heel + 11, -15.4, 7.8, 2.1, -0.04, 0.05 * Math.PI, 0.95 * Math.PI)
    g.stroke()
  })
}

// ------------------------------------------------------------------------------------------------ the bell
/** the round grey electric bell, 34 across, its striker at the bottom; origin at its centre */
export function bakeBell(S: number): Spr {
  return sprite(S, 46, 50, 23, 21, (g) => {
    // the mounting plate behind
    g.fillStyle = 'rgba(0,0,0,0.12)'
    g.beginPath()
    g.roundRect(-9, -20 + 2, 18, 40, 4)
    g.fill()
    g.fillStyle = '#B9B6AE'
    g.beginPath()
    g.roundRect(-9, -20, 18, 40, 4)
    g.fill()
    // the gong
    const r = 17
    const gg = g.createRadialGradient(-6, -6, 2, 0, 0, r)
    gg.addColorStop(0, '#E4E3DF')
    gg.addColorStop(0.55, '#A9A8A3')
    gg.addColorStop(1, '#75746F')
    g.fillStyle = 'rgba(0,0,0,0.16)'
    g.beginPath()
    g.arc(1.5, 2.5, r, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = gg
    g.beginPath()
    g.arc(0, 0, r, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = 'rgba(255,255,255,0.5)'
    g.lineWidth = 0.8
    g.beginPath()
    g.arc(0, 0, r - 4, Math.PI * 1.05, Math.PI * 1.55)
    g.stroke()
    g.fillStyle = '#8D8C87'
    g.beginPath()
    g.arc(0, 0, 3, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#C9C8C3'
    g.beginPath()
    g.arc(-0.8, -0.8, 1.2, 0, Math.PI * 2)
    g.fill()
    // the striker: a small hammer on a stem below the gong
    g.strokeStyle = '#55544F'
    g.lineWidth = 1.4
    g.beginPath()
    g.moveTo(0, r + 6)
    g.lineTo(0, r - 1)
    g.stroke()
    g.fillStyle = '#4A4945'
    g.beginPath()
    g.arc(0, r - 1.5, 2.4, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#6A6964'
    g.beginPath()
    g.roundRect(-4, r + 5, 8, 4, 1.2)
    g.fill()
  })
}

/** a soft round dust mote, 1 scene px across at scale 1 */
export function bakeMote(S: number): Spr {
  return sprite(S, 12, 12, 6, 6, (g) => {
    const rg = g.createRadialGradient(0, 0, 0, 0, 0, 6)
    rg.addColorStop(0, 'rgba(214,210,198,0.95)')
    rg.addColorStop(0.5, 'rgba(205,200,188,0.5)')
    rg.addColorStop(1, 'rgba(205,200,188,0)')
    g.fillStyle = rg
    g.beginPath()
    g.arc(0, 0, 6, 0, Math.PI * 2)
    g.fill()
  })
}
