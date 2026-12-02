// Keep It Up / 踢毽子 (kick.integ.life): a feather shuttlecock in a school corridor in winter. Tap under it and a
// padded cotton shoe kicks it back up. Nobody is drawn; everyone is a paper tag.
import { useEffect, useRef, useState } from 'react'
import { MoreMenu } from './components/MoreMenu'
import { applyMeta, t, type Key } from './i18n'
import { type GameApi, REST_X, qint, sceneToScreen, startGame, today } from './game'
import { isNewYear, quarter } from './model'
import { landing, live, offer, peakEvery, sharePeak, trackLanding } from './share'
import { act, startAnalytics, track } from './analytics'
import { sound } from './sound'

let booted = false

const Q = new URLSearchParams(location.search)
const SHOT = Q.get('shot')
const OG = SHOT === 'og'
/** shots that show the interface */
const UI = !SHOT || ['shuttle', 'air', 'top', 'zone', 'drop', 'frame', 'tags', 'keepout', 'rival'].includes(SHOT)
const NY = isNewYear(today())
/** the sender's best (?i=), for a recipient only: cards.ts kickRival, copied so the main bundle does not pull in
 *  cards.ts. Anything not ^\d{1,3}$ is ignored. Never sent to GA. */
const RIVAL: number | null = (() => {
  if (!landing.recipient && SHOT !== 'rival') return null
  const m = /^\d{1,3}$/.exec(Q.get('i') || '')
  return m ? Number(m[0]) : null
})()

const num = (k: string) => {
  try {
    return Number(localStorage.getItem(k)) || 0
  } catch {
    return 0
  }
}

type TagLine = { text: string; id: number; ms: number }

/** a paper tag under the count: cream paper, dark ink, 14 px, upright */
function PTag({ tag }: { tag: TagLine }) {
  const [on, setOn] = useState(true)
  useEffect(() => {
    const tm = window.setTimeout(() => setOn(false), tag.ms - 700)
    return () => window.clearTimeout(tm)
  }, [tag])
  return (
    <div className={`w-fit max-w-[min(300px,calc(100vw-24px))] text-balance rounded-[3px] border border-[#2B2A28]/10 bg-[#FBF8EE] px-2.5 py-[5px] text-[14px] leading-snug text-[#2B2A28] shadow-[0_3px_8px_rgba(60,50,30,.22)] transition-opacity duration-700 ${on ? 'opacity-100' : 'opacity-0'}`}>
      {tag.text}
    </div>
  )
}

/** the first-load hint, on the dado just above the shuttlecock lying on the floor */
function SceneHint({ text, hidden }: { text: string; hidden: boolean }) {
  const [x, y] = sceneToScreen(REST_X + 6, 672)
  return (
    <div style={{ left: x, top: y }} className={`pointer-events-none fixed z-10 -translate-x-1/2 -translate-y-1/2 transition-opacity duration-700 select-none ${hidden ? 'opacity-0' : 'animate-pulse opacity-100'}`}>
      <p className="whitespace-nowrap text-[15px] font-medium tracking-[0.06em] text-[#FBF8EE]" style={{ textShadow: '0 1px 4px rgba(20,40,25,.6)' }}>
        {text} ↓
      </p>
    </div>
  )
}

export default function App() {
  const host = useRef<HTMLDivElement>(null)
  const api = useRef<GameApi | null>(null)
  const [touched, setTouched] = useState(false)
  const [tags, setTags] = useState<TagLine[]>([])
  const [card, setCard] = useState('')
  const st = useRef({
    best: SHOT ? (qint('best', 0, 999) ?? 31) : num('kick.best'),
    f: SHOT ? 0 : num('kick.f'),
    d: SHOT ? 0 : num('kick.d'),
  })
  // in a still the count comes from the scripted kicks (or ?count=)
  const [n, setN] = useState(SHOT ? (qint('count', 0, 999) ?? 0) : 0)
  const [best, setBest] = useState(st.current.best)

  useEffect(() => {
    applyMeta('kick')
    const s = st.current
    /** tags: at most two at once, the newest last */
    const say = (text: string, ms = 4200) => {
      const tag = { text, id: performance.now() + Math.random(), ms: SHOT ? 600000 : ms }
      setTags((x) => [...x.filter((y) => y.text !== text).slice(-1), tag])
      if (!SHOT) window.setTimeout(() => setTags((x) => x.filter((y) => y.id !== tag.id)), tag.ms)
    }
    const once = new Set<string>()
    const line = (key: Key, ms?: number) => {
      if (once.has(key)) return false
      once.add(key)
      say(t(key), ms)
      return true
    }
    const save = (k: string, v: number) => {
      if (SHOT) return
      try {
        localStorage.setItem(k, String(v))
      } catch {
        /* private mode */
      }
    }
    const visit = { kicks: 0, drops: 0, highRow: 0, lastHigh: false, lowDrops: 0, passed: false, bestPeak: 0 }
    /** the card's numbers: best in a row, on the door frame, drops (all on this device) */
    const data = () => ({ n: s.best, f: s.f, d: s.d })
    const peak = (first: boolean, k = 0) => {
      if (SHOT || !api.current) return
      const p = { snap: api.current.snapshot(), data: data() }
      if (first) sharePeak('kick', p)
      else peakEvery('kick', k, p)
    }
    if (!SHOT && !booted) {
      booted = true
      startAnalytics('kick')
      // the ?i= number is the sender's and stays out of GA
      trackLanding({})
    }
    let idle = 0
    const armIdle = () => {
      window.clearTimeout(idle)
      if (!SHOT) idle = window.setTimeout(() => line('kick_l17'), 20000)
    }
    let doorTaps = 0

    const g = startGame(
      host.current!,
      {
        onReady: () => {
          if (SHOT === 'card') {
            void import('./card').then(async (m) => {
              const cd = await m.makeCard('kick', { snap: g.snapshot(), data: { n: 31, f: 1, d: 12 } })
              setCard(cd.url)
              document.body.dataset.ready = '1'
            })
            return
          }
          if (SHOT === 'tags') {
            say(t('kick_l5'))
            say(t('kick_l8'))
          } else if (SHOT === 'shuttle') say(t(NY ? 'kick_l1ny' : 'kick_l1'))
          else if (SHOT === 'frame') say(t('kick_l6'))
          document.body.dataset.ready = '1'
        },
        onFirst() {
          setTouched(true)
        },
        onTouch() {
          armIdle()
        },
        onKick(k) {
          if (k.up) {
            // a press that became a high kick (one kick, already counted)
            visit.highRow++
            visit.lastHigh = true
            line('kick_l10')
            if (visit.highRow >= 5) line('kick_l11')
            if (!SHOT) track('kick_hit', { n: k.n, c: 0, high: 1, save: 0 })
            return
          }
          visit.kicks++
          // high kicks in a row: every kick starts ordinary and may become high a moment later (k.up), so the run
          // breaks only when the kick before this one stayed ordinary
          if (!visit.lastHigh) visit.highRow = 0
          visit.lastHigh = false
          setN(k.n)
          if (k.n > s.best) {
            s.best = k.n
            setBest(k.n)
            save('kick.best', k.n)
          }
          if (k.save) line('kick_l12')
          if (k.n === 10) line('kick_l4')
          if (k.n === 20) line('kick_l5')
          if (k.n === 50) line('kick_l8')
          if (k.n === 100) line('kick_l9')
          if (RIVAL !== null && !visit.passed && k.n > RIVAL) {
            visit.passed = true
            say(t('kick_passed'))
          }
          if (!SHOT) {
            act('kick')
            if (k.n === 1 || k.n === 5 || k.n % 10 === 0) track('kick_hit', { n: k.n, c: quarter(k.c), high: k.high ? 1 : 0, save: k.save ? 1 : 0 })
            // otherwise every so often (peakEvery picks the counts); a bell's kick is its own peak (onBell). The
            // picture is taken at the top of the arc, 0.6 s on
            if (!(k.n % 30 === 0 && k.n <= 90)) window.setTimeout(() => peak(false, k.n), 700)
          }
        },
        onAir(inRow) {
          if (inRow === 3) line('kick_l13')
        },
        onDrop(lost, air) {
          setN(0)
          if (lost > 0) {
            visit.drops++
            s.d++
            save('kick.d', s.d)
          }
          if (lost === 1) line('kick_l2')
          if (lost === 29) line('kick_l15')
          visit.lowDrops = lost <= 2 ? visit.lowDrops + 1 : 0
          if (visit.lowDrops >= 3) line('kick_l3')
          visit.highRow = 0
          if (!SHOT) {
            act('drop')
            track('kick_drop', { n: lost, air })
            // a new best of 10 or more is a peak, taken at the drop that ends it
            if (lost >= 10 && lost === s.best && lost > visit.bestPeak) {
              visit.bestPeak = lost
              peak(true)
            }
          }
        },
        onBell(k) {
          s.f++
          save('kick.f', s.f)
          line('kick_l6')
          if (k === 90) window.setTimeout(() => line('kick_l16'), 1000)
          if (!SHOT) {
            act('bell')
            track('bell', { n: k })
            window.setTimeout(() => peak(true), 1000)
          }
        },
        onToss() {
          line('kick_l7')
        },
        onTap(what) {
          // the portals: portals.ts counts the taps (the second tap on the door's window offers knock; on a
          // shuttlecock on the frame, void)
          if (what === 'door') {
            doorTaps++
            if (line('kick_l14') && !SHOT) track('door')
            if (!SHOT) offer('kick', 'door', () => api.current?.doorAt() ?? null, doorTaps > 1 ? 300 : 0)
          }
          if (what === 'roof' && !SHOT) offer('kick', 'roof', () => api.current?.roofAt() ?? null, 300)
        },
      },
      t('kick_plate'),
    )
    api.current = g
    if (RIVAL !== null) window.setTimeout(() => say(t('kick_rival', { i: RIVAL }), 6500), SHOT ? 0 : 400)
    if (!SHOT) {
      window.setTimeout(() => line(NY ? 'kick_l1ny' : 'kick_l1'), 500)
      armIdle()
      live.data = data
      live.snap = () => api.current?.snapshot() ?? null
      const ric = (window as unknown as { requestIdleCallback?: (f: () => void, o?: object) => number }).requestIdleCallback
      if (ric) ric(() => sound.prewarm(), { timeout: 1500 })
      else window.setTimeout(() => sound.prewarm(), 600)
    }
    // the session, on leaving: once per new count
    let sent = ''
    const onVis = () => {
      if (SHOT || document.visibilityState !== 'hidden' || !visit.kicks) return
      const key = `${s.best}|${visit.kicks}`
      if (key === sent) return
      sent = key
      track('session_kick', { kicks: visit.kicks, drops: visit.drops, best: s.best })
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.clearTimeout(idle)
      document.removeEventListener('visibilitychange', onVis)
      g.dispose()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const unit = t('kick_unit')
  return (
    <>
      <div ref={host} />
      {UI && (
        <div className="pointer-events-none fixed left-4 top-3 z-10 select-none text-[#2B2A28]">
          <div className="flex items-baseline gap-1 leading-none">
            <span className="text-[44px] font-semibold tabular-nums tracking-tight">{n}</span>
            {unit && <span className="text-[15px] font-medium">{unit}</span>}
          </div>
          <div className="mt-1 text-[13px] font-medium text-[#2B2A28]/80 tabular-nums">{t('kick_best', { n: best })}</div>
        </div>
      )}
      {!OG && tags.length > 0 && (
        <div className="pointer-events-none fixed left-4 top-[120px] z-10 flex flex-col items-start gap-1.5 select-none">
          {tags.map((tg) => (
            <PTag key={tg.id} tag={tg} />
          ))}
        </div>
      )}
      {(!SHOT || SHOT === 'shuttle' || Q.has('hint')) && <SceneHint text={t('hint_kick')} hidden={touched} />}
      {OG && (
        <div className="pointer-events-none fixed left-[7%] top-1/2 flex w-[38%] -translate-y-1/2 flex-col justify-center gap-3 rounded-3xl bg-[#FBF8EE]/95 px-[3%] py-9 text-[#2B2A28] shadow-[0_10px_30px_rgba(0,0,0,.25)]">
          <div className="text-[66px] font-extrabold leading-none tracking-tight">{t('name_kick')}</div>
          <div className="max-w-[18ch] text-[26px] leading-snug text-[#2B2A28]/85">{t('kick_l1')}</div>
          <div className="mt-2 font-mono text-[18px] text-[#D2307A]">kick.integ.life</div>
        </div>
      )}
      {card && <img src={card} alt="" className="fixed inset-0 z-30 m-auto max-h-full max-w-full bg-[#5F8E6A] object-contain" />}
      {UI && <MoreMenu current="kick" />}
    </>
  )
}
