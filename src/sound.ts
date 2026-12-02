// Keep It Up's sound (spec section 6), synthesised with the shared AudioEngine. Starting recipes: the kick's thud and
// the washers' clink, the high kick's swing, a kick at air, the drop's pat, the bell, the tick on the door frame.
// Nothing plays between kicks. Haptics on Android: kick 8 ms, drop 15 ms, bell five pulses of 10 ms.
import { audio } from './engine/AudioEngine'
import { haptic } from './engine/juice'

/** silent while hidden, and in the scripted stills */
const STILL = new URLSearchParams(location.search).has('shot')
const quiet = () => STILL || document.hidden

/** the washers: two sines at 3.2 and 4.1 kHz, 50 ms */
const washers = (gain = 0.04, delay = 0) => {
  audio.tone({ freq: 3200, type: 'sine', dur: 0.05, gain, attack: 0.001, delay })
  audio.tone({ freq: 4100, type: 'sine', dur: 0.05, gain: gain * 0.8, attack: 0.001, delay })
}

export const sound = {
  unlock() {
    audio.unlock()
  },
  prewarm() {
    if (STILL) return
    audio.prewarm()
  },
  /** a kick: a 60 ms thud, 110 Hz falling to 70, its pitch 2 % higher per count up to 20; and the washers */
  kick(n: number) {
    if (quiet()) return
    const p = 1 + 0.02 * Math.min(20, Math.max(0, n - 1))
    audio.tone({ freq: 110 * p, freqEnd: 70 * p, type: 'sine', dur: 0.06, gain: 0.35, attack: 0.002 })
    washers()
    haptic(8)
  },
  /** the high kick: the thud at 140 Hz and 120 ms of noise at 1.5 kHz (the swing) */
  high() {
    if (quiet()) return
    audio.tone({ freq: 140, freqEnd: 90, type: 'sine', dur: 0.06, gain: 0.35, attack: 0.002 })
    audio.noise({ dur: 0.12, gain: 0.05, filter: 'bandpass', freq: 1500, q: 1.2, attack: 0.02 })
    washers()
    haptic(8)
  },
  /** a kick at air: 80 ms of noise at 900 Hz */
  air() {
    if (quiet()) return
    audio.noise({ dur: 0.08, gain: 0.02, filter: 'bandpass', freq: 900, q: 1, attack: 0.01 })
  },
  /** the drop: a 40 ms pat and one washer tick */
  drop() {
    if (quiet()) return
    audio.noise({ dur: 0.04, gain: 0.12, filter: 'lowpass', freq: 500, q: 0.7, attack: 0.002 })
    washers(0.025, 0.012)
    haptic(15)
  },
  /** a side wall: the washers alone, quieter */
  wall() {
    if (quiet()) return
    washers(0.02)
  },
  /** the bell: two sines at 1.9 and 2.4 kHz, beating at 25 Hz, 0.8 s */
  bell() {
    if (quiet()) return
    for (let i = 0; i < 20; i++) {
      const d = i * 0.04
      audio.tone({ freq: 1900, type: 'sine', dur: 0.035, gain: 0.035, attack: 0.004, delay: d })
      audio.tone({ freq: 2400, type: 'sine', dur: 0.035, gain: 0.025, attack: 0.004, delay: d })
    }
    haptic([10, 40, 10, 40, 10, 40, 10, 40, 10])
  },
  /** landing on the door frame: a dry 30 ms tick at 1.1 kHz */
  frame() {
    if (quiet()) return
    audio.tone({ freq: 1100, type: 'triangle', dur: 0.03, gain: 0.06, attack: 0.001 })
  },
}
