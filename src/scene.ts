// Keep It Up: the corridor, baked once per resize into the base canvas (spec section 4). A low side view of a school
// corridor wall in flat winter daylight from the left: cream limewash with roller marks, a green painted dado with a
// darker line and chips, grey concrete with fine curved cracks and one trowel swirl; a frosted corridor window with a
// cast-iron radiator under it; the classroom door at the right edge with its ledge, its dark window with a timetable
// taped inside, and the class plate. The bell is drawn live (it shakes); so are the shuttlecocks on the ledge.
import { rng } from './model'

type G = CanvasRenderingContext2D

export const WALL = '#E9E3D2'
export const DADO = '#5F8E6A'
export const DADO_Y = 440
export const FLOOR_TOP = 700
export const CONCRETE = '#9C9B94'
/** the door: frame x 282..390, y 250..700; ledge 242..250; window 312..362 x 300..360 */
export const DOOR = { x0: 282, x1: 390, y0: 250, y1: 700, ledge: 242 }
export const DOOR_WIN = { x0: 312, x1: 362, y0: 300, y1: 360 }
/** The view is moved 92 px down (game.ts CAM), so the paper tags under the count (screen y 120..227) cover scene
 *  y 212..319 at the left. The class plate goes beside the door, not above it (the frame's top is where the
 *  shuttlecocks park, x 318..356, up to y 150), and the bell under it, both between the window and the door. */
export const PLATE = { x: 228, y: 336 }
export const BELL = { x: 228, y: 398 }
/** the corridor window and the radiator under it */
const WIN = { x0: 38, x1: 174, y0: 326, y1: 426 }
const RAD = { x0: 46, x1: 166, y0: 568, y1: 680 }

/** the scene from x `l` to `r` and y `t` to `b` (beyond 0..390 and 0..844 on wide or tall screens). `plate` is the
 *  class plate's text in the visitor's language. */
export function drawScene(g: G, l: number, r: number, b: number, t: number, plate: string) {
  const rand = rng(97)
  // ------------------------------------------------------------ the wall: limewash, light from the left
  const wg = g.createLinearGradient(l, 0, r, 0)
  wg.addColorStop(0, '#EFEADB')
  wg.addColorStop(0.5, WALL)
  wg.addColorStop(1, '#E1DAC7')
  g.fillStyle = wg
  g.fillRect(l, t, r - l, DADO_Y - t)
  // roller marks: soft vertical bands a roller's width, a shade lighter or darker, and their faint edges
  for (let x = l - 20; x < r; x += 26 + rand() * 14) {
    const w = 22 + rand() * 10
    const dark = rand() < 0.5
    const a = 0.006 + rand() * 0.01
    const bg = g.createLinearGradient(x, 0, x + w, 0)
    const c = dark ? `rgba(120,105,80,${a})` : `rgba(255,255,250,${a * 1.6})`
    bg.addColorStop(0, 'rgba(0,0,0,0)')
    bg.addColorStop(0.2, c)
    bg.addColorStop(0.8, c)
    bg.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = bg
    g.fillRect(x, t, w, DADO_Y - t)
  }
  // a damp-ish shadow just above the dado line
  const sg = g.createLinearGradient(0, DADO_Y - 30, 0, DADO_Y)
  sg.addColorStop(0, 'rgba(120,110,90,0)')
  sg.addColorStop(1, 'rgba(120,110,90,0.07)')
  g.fillStyle = sg
  g.fillRect(l, DADO_Y - 30, r - l, 30)

  // ------------------------------------------------------------ the dado: matt green, a darker line on top, chips
  const dg = g.createLinearGradient(l, 0, r, 0)
  dg.addColorStop(0, '#66956F')
  dg.addColorStop(0.5, DADO)
  dg.addColorStop(1, '#56835F')
  g.fillStyle = dg
  g.fillRect(l, DADO_Y, r - l, FLOOR_TOP - DADO_Y)
  // brush strokes, horizontal and faint
  for (let i = 0; i < 26; i++) {
    const y = DADO_Y + 8 + rand() * (FLOOR_TOP - DADO_Y - 16)
    const x = l + rand() * (r - l)
    g.strokeStyle = rand() < 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.035)'
    g.lineWidth = 2 + rand() * 3
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(x + 40, y + (rand() - 0.5) * 3, x + 80 + rand() * 60, y + (rand() - 0.5) * 2)
    g.stroke()
  }
  g.fillStyle = '#44694E'
  g.fillRect(l, DADO_Y, r - l, 3)
  g.fillStyle = 'rgba(255,255,255,0.12)'
  g.fillRect(l, DADO_Y + 3, r - l, 0.8)
  // chips showing the cream under the paint: small rounded flakes, most near the top line and near the floor
  const chip = (cx: number, cy: number, s: number) => {
    g.fillStyle = '#DCD5C0'
    g.beginPath()
    g.moveTo(cx - s, cy)
    g.bezierCurveTo(cx - s, cy - s * 0.8, cx + s * 0.3, cy - s * 0.9, cx + s * 1.1, cy - s * 0.2)
    g.bezierCurveTo(cx + s * 1.3, cy + s * 0.5, cx + s * 0.2, cy + s * 0.8, cx - s * 0.4, cy + s * 0.6)
    g.quadraticCurveTo(cx - s * 1.1, cy + s * 0.4, cx - s, cy)
    g.fill()
    g.strokeStyle = 'rgba(40,60,45,0.35)'
    g.lineWidth = 0.5
    g.stroke()
  }
  for (const [x, y, s] of [
    [22, 446, 2.2],
    [168, 444, 1.6],
    [252, 452, 2.6],
    [74, 612, 1.8],
    [40, 690, 2.4],
    [262, 688, 1.7],
    [-60, 520, 2.4],
    [430, 470, 2],
  ])
    chip(x, y, s)

  drawWindow(g, rand)
  drawRadiator(g)

  // ------------------------------------------------------------ the floor: concrete, matt, cracks and a trowel swirl
  const fg = g.createLinearGradient(0, FLOOR_TOP, 0, b)
  fg.addColorStop(0, '#8E8D86')
  fg.addColorStop(0.12, CONCRETE)
  fg.addColorStop(1, '#A4A39C')
  g.fillStyle = fg
  g.fillRect(l, FLOOR_TOP, r - l, b - FLOOR_TOP)
  // a dark skirting edge where wall meets floor, and the wall's soft shadow on the floor
  g.fillStyle = '#3F5E46'
  g.fillRect(l, FLOOR_TOP - 2, r - l, 2)
  const fs = g.createLinearGradient(0, FLOOR_TOP, 0, FLOOR_TOP + 14)
  fs.addColorStop(0, 'rgba(40,40,36,0.22)')
  fs.addColorStop(1, 'rgba(40,40,36,0)')
  g.fillStyle = fs
  g.fillRect(l, FLOOR_TOP, r - l, 14)
  // mottling: soft darker and lighter patches
  for (let i = 0; i < 34; i++) {
    const x = l + rand() * (r - l)
    const y = FLOOR_TOP + 10 + rand() * (b - FLOOR_TOP)
    const rr = 10 + rand() * 26
    const mg = g.createRadialGradient(x, y, 0, x, y, rr)
    const c = rand() < 0.5 ? '70,68,62' : '190,188,180'
    mg.addColorStop(0, `rgba(${c},${0.05 + rand() * 0.04})`)
    mg.addColorStop(1, `rgba(${c},0)`)
    g.fillStyle = mg
    g.fillRect(x - rr, y - rr * 0.5, rr * 2, rr)
  }
  // fine specks of aggregate
  for (let i = 0; i < 260; i++) {
    const x = l + rand() * (r - l)
    const y = FLOOR_TOP + 4 + rand() * (b - FLOOR_TOP)
    g.fillStyle = rand() < 0.5 ? 'rgba(60,58,52,0.22)' : 'rgba(225,223,215,0.3)'
    g.fillRect(x, y, 0.8, 0.6)
  }
  // the trowel swirl: a few nested arcs, lighter, very faint
  g.lineCap = 'round'
  for (let i = 0; i < 4; i++) {
    g.strokeStyle = `rgba(230,228,220,${0.1 - i * 0.015})`
    g.lineWidth = 3.2 - i * 0.4
    g.beginPath()
    g.ellipse(96, 806, 40 - i * 6, 11 - i * 1.6, -0.08, Math.PI * (1.05 + i * 0.05), Math.PI * (1.95 - i * 0.04))
    g.stroke()
  }
  g.strokeStyle = 'rgba(60,58,52,0.08)'
  g.lineWidth = 1
  g.beginPath()
  g.ellipse(96, 808, 42, 12, -0.08, Math.PI * 1.1, Math.PI * 1.9)
  g.stroke()
  // fine cracks, curved: two from the wall and one hairline across
  const crack = (pts: number[], w: number) => {
    g.strokeStyle = 'rgba(52,50,46,0.4)'
    g.lineWidth = w
    g.beginPath()
    g.moveTo(pts[0], pts[1])
    for (let i = 2; i + 3 < pts.length; i += 4) g.quadraticCurveTo(pts[i], pts[i + 1], pts[i + 2], pts[i + 3])
    g.stroke()
    g.strokeStyle = 'rgba(230,228,220,0.25)'
    g.lineWidth = w * 0.7
    g.beginPath()
    g.moveTo(pts[0], pts[1] + 0.7)
    for (let i = 2; i + 3 < pts.length; i += 4) g.quadraticCurveTo(pts[i], pts[i + 1] + 0.7, pts[i + 2], pts[i + 3] + 0.7)
    g.stroke()
  }
  crack([58, 701, 64, 714, 52, 726, 44, 736, 56, 750], 0.7)
  crack([52, 726, 34, 732, 22, 744], 0.5)
  crack([142, 701, 150, 716, 144, 728, 138, 740, 152, 756], 0.6)
  crack([-40, 760, 20, 772, 60, 770, 110, 768, 140, 786], 0.45)

  drawDoor(g, rand, plate)
}

/** the frosted corridor window: a green wooden frame, four panes of frosted glass, frost ferns along the bottoms */
function drawWindow(g: G, rand: () => number) {
  const { x0, x1, y0, y1 } = WIN
  // the reveal's shadow and the sill
  g.fillStyle = 'rgba(90,80,60,0.12)'
  g.fillRect(x0 - 2, y0 - 2, x1 - x0 + 7, y1 - y0 + 8)
  g.fillStyle = '#6E9478'
  g.fillRect(x0 - 5, y0 - 5, x1 - x0 + 10, y1 - y0 + 10)
  // glass: brighter, bluish white, light from the upper left
  const mw = (x0 + x1) / 2
  const mh = y0 + (y1 - y0) * 0.42
  const panes = [
    [x0, y0, mw - 2, mh - 2],
    [mw + 2, y0, x1, mh - 2],
    [x0, mh + 2, mw - 2, y1],
    [mw + 2, mh + 2, x1, y1],
  ]
  for (const [a, b2, c, d] of panes) {
    const gg = g.createLinearGradient(a, b2, c, d)
    gg.addColorStop(0, '#F4F6F4')
    gg.addColorStop(0.6, '#E0E7E8')
    gg.addColorStop(1, '#CDD7DA')
    g.fillStyle = gg
    g.fillRect(a, b2, c - a, d - b2)
    // the frost's grain
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(255,255,255,${0.15 + rand() * 0.2})`
      g.fillRect(a + rand() * (c - a), b2 + rand() * (d - b2), 1, 1)
    }
    // frost ferns growing up from the bottom corners: curved fronds
    g.save()
    g.beginPath()
    g.rect(a, b2, c - a, d - b2)
    g.clip()
    g.lineCap = 'round'
    for (let k = 0; k < 4; k++) {
      const sx = a + 4 + rand() * (c - a - 8)
      const sy = d
      const len = 14 + rand() * 22
      const lean = (rand() - 0.5) * 1.2
      g.strokeStyle = 'rgba(255,255,255,0.75)'
      g.lineWidth = 0.8
      g.beginPath()
      g.moveTo(sx, sy)
      g.quadraticCurveTo(sx + lean * len * 0.3, sy - len * 0.6, sx + lean * len * 0.7, sy - len)
      g.stroke()
      g.lineWidth = 0.5
      for (let j = 1; j < 7; j++) {
        const u = j / 7
        const px = sx + lean * len * 0.7 * u * u + lean * len * 0.3 * 2 * u * (1 - u)
        const py = sy - len * u
        for (const sd of [-1, 1]) {
          const fl = (1 - u) * 6 + 1.5
          g.beginPath()
          g.moveTo(px, py)
          g.quadraticCurveTo(px + sd * fl * 0.6, py - fl * 0.1, px + sd * fl, py - fl * 0.6)
          g.stroke()
        }
      }
    }
    // the frost thickest at the bottom
    const fr = g.createLinearGradient(0, d - 22, 0, d)
    fr.addColorStop(0, 'rgba(255,255,255,0)')
    fr.addColorStop(1, 'rgba(255,255,255,0.55)')
    g.fillStyle = fr
    g.fillRect(a, d - 22, c - a, 22)
    g.restore()
  }
  // the frame bars' shading
  g.fillStyle = 'rgba(255,255,255,0.18)'
  g.fillRect(x0 - 5, y0 - 5, x1 - x0 + 10, 1)
  g.fillRect(x0 - 5, y0 - 5, 1, y1 - y0 + 10)
  // the sill: a ledge with a lit top
  g.fillStyle = '#577D61'
  g.fillRect(x0 - 10, y1 + 5, x1 - x0 + 20, 5)
  g.fillStyle = 'rgba(255,255,255,0.25)'
  g.fillRect(x0 - 10, y1 + 5, x1 - x0 + 20, 1)
  g.fillStyle = 'rgba(60,50,30,0.12)'
  g.fillRect(x0 - 8, y1 + 10, x1 - x0 + 18, 4)
  // a latch
  g.fillStyle = '#B7B6AE'
  g.fillRect(mw - 1.5, mh + 10, 3, 9)
}

/** a cast-iron radiator painted silver, its sections rounded at both ends, on two short legs, with its pipe */
function drawRadiator(g: G) {
  const { x0, x1, y0, y1 } = RAD
  // the shadow on the dado
  g.fillStyle = 'rgba(20,40,25,0.22)'
  g.beginPath()
  g.roundRect(x0 + 3, y0 + 4, x1 - x0, y1 - y0 + 2, 6)
  g.fill()
  // the pipe: in from the left low down, out at the top right into the wall
  g.fillStyle = '#A9ACA8'
  g.fillRect(x0 - 26, y1 - 20, 28, 6)
  g.fillRect(x1 - 2, y0 + 8, 18, 6)
  g.fillStyle = 'rgba(255,255,255,0.3)'
  g.fillRect(x0 - 26, y1 - 20, 28, 1.4)
  g.fillRect(x1 - 2, y0 + 8, 18, 1.4)
  // legs
  g.fillStyle = '#7F827E'
  g.fillRect(x0 + 6, y1, 5, FLOOR_TOP - y1 - 1)
  g.fillRect(x1 - 11, y1, 5, FLOOR_TOP - y1 - 1)
  const n = 12
  const w = (x1 - x0) / n
  for (let i = 0; i < n; i++) {
    const x = x0 + i * w
    const sg = g.createLinearGradient(x, 0, x + w, 0)
    sg.addColorStop(0, '#DDDFDB')
    sg.addColorStop(0.35, '#C3C6C2')
    sg.addColorStop(1, '#8F928E')
    g.fillStyle = sg
    g.beginPath()
    g.roundRect(x + 0.8, y0, w - 1.6, y1 - y0, (w - 1.6) / 2)
    g.fill()
    // the waist between the top and bottom headers
    g.fillStyle = 'rgba(60,62,58,0.25)'
    g.beginPath()
    g.roundRect(x + w / 2 - 1.2, y0 + 14, 2.4, y1 - y0 - 28, 1.2)
    g.fill()
  }
  // the headers joining the sections
  for (const y of [y0 + 6, y1 - 10]) {
    const hg = g.createLinearGradient(0, y, 0, y + 6)
    hg.addColorStop(0, '#D4D6D2')
    hg.addColorStop(1, '#8E918D')
    g.fillStyle = hg
    g.beginPath()
    g.roundRect(x0, y, x1 - x0, 6, 3)
    g.fill()
  }
}

/** the classroom door at the right edge: frame, ledge, the leaf in dull yellow worn round the handle, the window with
 *  the timetable taped inside, and the class plate above */
function drawDoor(g: G, rand: () => number, plate: string) {
  const { x0, x1, y0, y1, ledge } = DOOR
  // the casing: painted the same yellow, darker, with a shadow on the wall to its left
  g.fillStyle = 'rgba(70,60,40,0.16)'
  g.fillRect(x0 - 5, ledge + 2, 5, y1 - ledge - 2)
  g.fillStyle = '#A9874A'
  g.fillRect(x0, y0, x1 - x0, y1 - y0)
  g.fillStyle = 'rgba(255,240,200,0.25)'
  g.fillRect(x0, y0, 1.5, y1 - y0)
  // the ledge: the frame's top, 8 deep, a lit top face and a dark underside
  g.fillStyle = '#9A7B42'
  g.fillRect(x0 - 6, ledge, x1 - x0 + 12, 8)
  g.fillStyle = '#C9AE76'
  g.fillRect(x0 - 6, ledge, x1 - x0 + 12, 2.2)
  g.fillStyle = 'rgba(40,30,15,0.35)'
  g.fillRect(x0 - 6, ledge + 8, x1 - x0 + 12, 2)
  // the leaf
  const lx0 = x0 + 9
  // the right casing shows too (on a wide screen the wall goes on past the door)
  const lx1 = x1 - 9
  const ly0 = y0 + 9
  const lg = g.createLinearGradient(lx0, 0, lx1, 0)
  lg.addColorStop(0, '#CFAB62')
  lg.addColorStop(1, '#BF9A52')
  g.fillStyle = lg
  g.fillRect(lx0, ly0, lx1 - lx0, y1 - ly0)
  g.fillStyle = 'rgba(60,40,10,0.35)'
  g.fillRect(lx0, ly0, 1.5, y1 - ly0)
  // panels: recessed, with a lit lower edge
  const panel = (px0: number, py0: number, px1: number, py1: number) => {
    g.strokeStyle = 'rgba(90,64,24,0.45)'
    g.lineWidth = 1.4
    g.strokeRect(px0, py0, px1 - px0, py1 - py0)
    g.strokeStyle = 'rgba(255,240,200,0.35)'
    g.lineWidth = 0.8
    g.beginPath()
    g.moveTo(px0 + 1, py1 + 0.8)
    g.lineTo(px1 + 0.8, py1 + 0.8)
    g.lineTo(px1 + 0.8, py0 + 1)
    g.stroke()
  }
  panel(lx0 + 10, 560, lx1 - 14, 676)
  panel(lx0 + 10, 392, lx1 - 14, 530)
  // the window: dark, nothing behind it, a timetable taped inside
  const w = DOOR_WIN
  g.fillStyle = '#8C6E38'
  g.fillRect(w.x0 - 3, w.y0 - 3, w.x1 - w.x0 + 6, w.y1 - w.y0 + 6)
  const wg = g.createLinearGradient(w.x0, w.y0, w.x1, w.y1)
  wg.addColorStop(0, '#36404D')
  wg.addColorStop(1, '#2B3440')
  g.fillStyle = wg
  g.fillRect(w.x0, w.y0, w.x1 - w.x0, w.y1 - w.y0)
  // the timetable: ruled lines too small to read, slightly askew, two pieces of tape
  g.save()
  g.translate(343, 332)
  g.rotate(-0.04)
  g.fillStyle = '#D9D6CC'
  g.fillRect(-14, -21, 28, 38)
  g.strokeStyle = 'rgba(60,60,70,0.55)'
  g.lineWidth = 0.4
  for (let i = 0; i < 9; i++) {
    g.beginPath()
    g.moveTo(-12, -16 + i * 4)
    g.lineTo(12, -16 + i * 4)
    g.stroke()
  }
  for (const x of [-6, 0, 6]) {
    g.beginPath()
    g.moveTo(x, -16)
    g.lineTo(x, 16)
    g.stroke()
  }
  g.fillStyle = 'rgba(60,60,70,0.5)'
  g.fillRect(-10, -19.5, 14, 1.4)
  g.fillStyle = 'rgba(240,235,210,0.55)'
  g.save()
  g.rotate(0.5)
  g.fillRect(-14, -21 + 4, 9, 3.4)
  g.restore()
  g.save()
  g.translate(14, -21)
  g.rotate(-0.5)
  g.fillRect(-5, -2, 9, 3.4)
  g.restore()
  g.restore()
  // a cold reflection across the glass
  g.fillStyle = 'rgba(255,255,255,0.06)'
  g.beginPath()
  g.moveTo(w.x0, w.y0 + 22)
  g.lineTo(w.x0 + 22, w.y0)
  g.lineTo(w.x0 + 32, w.y0)
  g.lineTo(w.x0, w.y0 + 32)
  g.closePath()
  g.fill()
  // the handle, and the paint worn pale round it
  const hx = lx0 + 13
  const hy = 486
  const wear = g.createRadialGradient(hx + 4, hy, 2, hx + 4, hy, 26)
  wear.addColorStop(0, 'rgba(236,222,186,0.55)')
  wear.addColorStop(0.6, 'rgba(228,210,166,0.2)')
  wear.addColorStop(1, 'rgba(232,214,170,0)')
  g.fillStyle = wear
  g.beginPath()
  g.ellipse(hx + 4, hy, 22, 28, 0, 0, Math.PI * 2)
  g.fill()
  for (let i = 0; i < 14; i++) {
    g.fillStyle = 'rgba(150,120,70,0.25)'
    g.fillRect(hx - 8 + rand() * 24, hy - 18 + rand() * 36, 1.6 + rand() * 2, 0.7)
  }
  g.fillStyle = '#6B6A64'
  g.beginPath()
  g.roundRect(hx - 2.5, hy - 11, 5, 22, 2)
  g.fill()
  g.fillStyle = '#9C9B94'
  g.beginPath()
  g.roundRect(hx - 2, hy - 2, 14, 4, 2)
  g.fill()
  g.fillStyle = 'rgba(255,255,255,0.4)'
  g.fillRect(hx - 1, hy - 1.8, 12, 1)
  // a scuffed kick plate at the bottom
  g.fillStyle = 'rgba(80,60,30,0.18)'
  g.fillRect(lx0, y1 - 18, lx1 - lx0, 18)

  // the class plate: small, white, dark blue text, upright
  const pw = Math.max(70, Math.min(100, g.measureText(plate).width + 22))
  g.font = '600 15px ui-sans-serif, system-ui, -apple-system, "PingFang SC", "Noto Sans SC", sans-serif'
  const tw = g.measureText(plate).width
  const W = Math.max(pw, tw + 20)
  g.fillStyle = 'rgba(60,50,30,0.18)'
  g.beginPath()
  g.roundRect(PLATE.x - W / 2 + 1.5, PLATE.y - 12 + 2, W, 24, 3)
  g.fill()
  g.fillStyle = '#F7F6F1'
  g.beginPath()
  g.roundRect(PLATE.x - W / 2, PLATE.y - 12, W, 24, 3)
  g.fill()
  g.strokeStyle = '#2A4A86'
  g.lineWidth = 1
  g.beginPath()
  g.roundRect(PLATE.x - W / 2 + 2.5, PLATE.y - 9.5, W - 5, 19, 2)
  g.stroke()
  g.fillStyle = '#1F3A72'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(plate, PLATE.x, PLATE.y + 0.5)
}
