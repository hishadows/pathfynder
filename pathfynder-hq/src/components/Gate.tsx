import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useTheme } from '../lib/theme'

const CONFETTI_COLORS = ['#8B5CF6', '#D946EF', '#EC4899', '#F59E0B', '#22D3EE']

function greeting(): string {
  const h = new Date().getHours()
  if (h >= 5 && h <= 11) return 'Good morning ☀️'
  if (h >= 12 && h <= 16) return 'Good afternoon 🌤️'
  if (h >= 17 && h <= 21) return 'Good evening 🌙'
  return 'Up late? 🦉'
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export default function Gate({ onPass }: { onPass: () => void }) {
  const { theme, toggle } = useTheme()
  const next = theme === 'light' ? 'dark' : 'light'
  const [pw, setPw] = useState('')
  const [err, setErr] = useState(false)
  const [checking, setChecking] = useState(false)
  const [success, setSuccess] = useState(false)
  const [show, setShow] = useState(false)
  const [shakes, setShakes] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const timer = useRef<number>()
  const hello = useMemo(greeting, [])
  const confetti = useMemo(() => Array.from({ length: 24 }, (_, i) => {
    const a = Math.random() * Math.PI * 2
    const d = 90 + Math.random() * 130
    return {
      dx: Math.cos(a) * d, dy: Math.sin(a) * d - 30, rot: (Math.random() - 0.5) * 900,
      dl: Math.random() * 0.12, c: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    }
  }), [])

  useEffect(() => {
    if (!window.matchMedia('(pointer: coarse)').matches) inputRef.current?.focus()
    return () => window.clearTimeout(timer.current)
  }, [])

  const fail = () => {
    setErr(true)
    setShakes((n) => n + 1)
    inputRef.current?.focus()
    inputRef.current?.select()
  }

  const submit = async () => {
    if (checking || success) return
    if (!pw) { fail(); return }
    setChecking(true)
    try {
      const { data, error } = await supabase.rpc('hq_check', { p_pass: pw })
      if (!error && data === true) {
        try { sessionStorage.setItem('hq_pass', pw) } catch { /* storage unavailable */ }
        setSuccess(true)
        timer.current = window.setTimeout(onPass, reducedMotion() ? 150 : 900)
      } else fail()
    } catch { fail() }
    finally { setChecking(false) }
  }

  const shakeCls = shakes === 0 ? '' : shakes % 2 ? 'gate-shake-a' : 'gate-shake-b'

  return (
    <div className="relative min-h-[100dvh] overflow-hidden bg-bg flex items-center justify-center px-4"
      style={{
        paddingTop: 'max(1rem, env(safe-area-inset-top))', paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(1rem, env(safe-area-inset-left))', paddingRight: 'max(1rem, env(safe-area-inset-right))',
      }}>
      {/* background glows */}
      <div aria-hidden className="absolute inset-0 pointer-events-none">
        <div className="gate-blob gate-blob-a" style={{ width: 340, height: 340, top: '-8%', left: '-12%', background: '#8B5CF6' }} />
        <div className="gate-blob gate-blob-b" style={{ width: 300, height: 300, bottom: '-6%', right: '-10%', background: '#EC4899' }} />
        <div className="gate-blob gate-blob-c" style={{ width: 260, height: 260, top: '40%', right: '10%', background: '#3B82F6' }} />
        <svg className="absolute inset-0 w-full h-full" viewBox="0 0 390 800" preserveAspectRatio="xMidYMid slice" fill="none">
          <path className="gate-road" pathLength={2000} d="M-20 700 C 120 640, 40 520, 200 480 S 360 360, 270 250 S 80 160, 410 60"
            stroke="#D946EF" strokeOpacity=".35" strokeWidth="3" strokeLinecap="round" strokeDasharray="14 12" />
        </svg>
      </div>

      <button type="button" onClick={toggle} aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`}
        className="absolute z-10 w-10 h-10 flex items-center justify-center rounded-full bg-surface/70 backdrop-blur border border-border2 text-txt-dim hover:text-txt"
        style={{ top: 'max(1rem, env(safe-area-inset-top))', right: 'max(1rem, env(safe-area-inset-right))' }}>
        {theme === 'light' ? (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
          </svg>
        ) : (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </svg>
        )}
      </button>

      <div className="gate-enter relative z-[1] w-full max-w-[360px]">
        <div className={shakeCls}>
          <div className="relative overflow-hidden rounded-3xl border border-border2 bg-surface/70 backdrop-blur-xl px-6 pt-10 pb-7 text-center"
            style={{ boxShadow: '0 24px 60px -20px rgba(139,92,246,.35), 0 4px 16px rgba(0,0,0,.15)' }}>
            {success && (
              <div aria-hidden className="absolute left-0 right-0 top-3 h-6 pointer-events-none overflow-hidden">
                <div className="absolute left-4 right-4 top-[17px] border-t-2 border-dashed border-border2" />
                <span className="gate-car">🚗</span>
              </div>
            )}

            <div className="relative mx-auto mb-5 w-[72px] h-[72px]">
              <div aria-hidden className="absolute -inset-2 rounded-[28px] opacity-60 blur-md"
                style={{ background: 'linear-gradient(135deg,#8B5CF6,#EC4899)' }} />
              <div className="relative w-full h-full bg-white rounded-2xl shadow-lg flex items-center justify-center overflow-hidden">
                <img src="/logo.png" alt="Pathfynder" width={56} height={56} className="gate-bob w-14 h-14 object-contain" />
              </div>
              {success && confetti.map((p, i) => (
                <span key={i} aria-hidden className="gate-confetti"
                  style={{ background: p.c, '--dx': `${p.dx}px`, '--dy': `${p.dy}px`, '--rot': `${p.rot}deg`, '--dl': `${p.dl}s` } as React.CSSProperties} />
              ))}
            </div>

            <h1 className="font-display text-[28px] leading-tight font-bold">{hello}</h1>
            <div className="text-xs text-txt-muted mt-1 mb-6">Pathy HQ · restricted access</div>

            <form onSubmit={(e) => { e.preventDefault(); void submit() }}>
              <div className={`gate-field relative rounded-xl mb-2 ${err ? 'gate-field-err' : ''}`}>
                <input
                  ref={inputRef}
                  type={show ? 'text' : 'password'} value={pw} placeholder="Enter passphrase" aria-label="Passphrase"
                  autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="go"
                  onChange={(e) => { setPw(e.target.value); setErr(false) }}
                  className="w-full h-12 pl-4 pr-12 bg-transparent rounded-xl text-txt text-base outline-none placeholder:text-txt-muted"
                />
                <button type="button" onClick={() => setShow((s) => !s)}
                  aria-label={show ? 'Hide passphrase' : 'Show passphrase'}
                  className="absolute right-1 top-1 w-10 h-10 flex items-center justify-center rounded-lg text-txt-muted hover:text-txt">
                  {show ? (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M17.9 17.9A10.1 10.1 0 0 1 12 20C5 20 1 12 1 12a18 18 0 0 1 5.1-5.9M9.9 4.2A9 9 0 0 1 12 4c7 0 11 8 11 8a18 18 0 0 1-2.2 3.2M1 1l22 22" />
                      <path d="M14.1 14.1a3 3 0 1 1-4.2-4.2" />
                    </svg>
                  ) : (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M1 12S5 4 12 4s11 8 11 8-4 8-11 8S1 12 1 12z" /><circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>

              <div aria-live="polite" className="min-h-[20px] text-xs text-red mb-2">
                {err && 'Nope, that’s not it. Try again 🙈'}
              </div>

              <button type="submit" disabled={checking || success}
                className="gate-btn w-full h-12 rounded-xl text-white font-display font-semibold flex items-center justify-center gap-2 disabled:opacity-80">
                {checking ? (
                  <>
                    <svg className="animate-spin" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
                      <path d="M21 12a9 9 0 1 1-6.2-8.56" />
                    </svg>
                    Checking…
                  </>
                ) : success ? 'Welcome back ✨' : 'Let me in →'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}
