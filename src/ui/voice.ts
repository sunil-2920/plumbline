import { native } from './native'

/** Spoken guidance, because people stand too far away to read the screen. */
export class Voice {
  on = true
  private last = ''
  private at = 0
  say(text: string, gapMs = 0) {
    if (!this.on || !(native || 'speechSynthesis' in window)) return
    const now = performance.now()
    if (gapMs && text === this.last && now - this.at < gapMs * 2) return
    if (gapMs && now - this.at < gapMs) return
    this.last = text; this.at = now
    if (native) { void native.say({ text }); return }
    speechSynthesis.cancel()
    speechSynthesis.speak(new SpeechSynthesisUtterance(text))
  }
  stop() { if (native) void native.hush(); else if ('speechSynthesis' in window) speechSynthesis.cancel() }
}
