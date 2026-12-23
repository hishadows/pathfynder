import { useEffect, useRef, useState, type FormEvent } from 'react'
import Icon from '../components/Icon'
import { checkPass, setPass } from '../lib/api'

export default function Login({ away, onPass }: { away: boolean; onPass: () => void }) {
  const [pw, setPw] = useState('')
  const [state, setState] = useState<'idle' | 'checking' | 'wrong' | 'offline' | 'ok'>('idle')
  const [show, setShow] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const timer = useRef<number>()

  useEffect(() => {
    if (!window.matchMedia('(pointer: coarse)').matches) input.current?.focus()
    return () => window.clearTimeout(timer.current)
  }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (state === 'checking' || state === 'ok') return
    if (!pw) { setState('wrong'); input.current?.focus(); return }
    setState('checking')
    try {
      if (await checkPass(pw)) {
        setPass(pw)
        setState('ok')
        timer.current = window.setTimeout(onPass, 700)
        return
      }
      setState('wrong')
      input.current?.select()
    } catch { setState('offline') }
  }

  const error = state === 'wrong' ? 'That passphrase is not right. Try again.'
    : state === 'offline' ? "Couldn't check the passphrase. Check your connection and try again." : ''

  return (
    <div className="login">
      <svg className="login-road" viewBox="0 0 390 480" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
        <path d="M-30 470C120 440 60 300 190 270S330 170 300 90" fill="none" stroke="var(--track)" strokeWidth="64" strokeLinecap="round" />
        <path d="M-30 470C120 440 60 300 190 270S330 170 300 90" fill="none" stroke="var(--hero-line)" strokeWidth="4" strokeDasharray="18 18" opacity=".85" />
        <path d="M300 104c-22-24-34-40-34-58a34 34 0 0 1 68 0c0 18-12 34-34 58z" fill="var(--hero-txt)" />
        <circle cx="300" cy="46" r="12" fill="var(--pin)" />
      </svg>
      <form className="login-card" onSubmit={submit}>
        <img src="/logo.png" alt="Pathfynder" width={56} height={56} />
        <div>
          <h1>{state === 'ok' ? 'Welcome back, Pranay' : 'Pathy HQ'}</h1>
          <p>{state === 'ok' ? 'Loading today…' : away ? 'You were away for a while. Enter your passphrase to go on.' : 'Enter your passphrase to see today.'}</p>
        </div>
        <div className="login-label">
          <label htmlFor="pass">Passphrase</label>
          <span className={`login-field ${error ? 'bad' : state === 'ok' ? 'good' : ''}`}>
            <input id="pass" ref={input} type={show ? 'text' : 'password'} value={pw} placeholder="Enter passphrase"
              autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="go"
              aria-invalid={!!error} onChange={(e) => { setPw(e.target.value); setState('idle') }} />
            <button type="button" className="icon-btn" aria-label={show ? 'Hide passphrase' : 'Show passphrase'} onClick={() => setShow(!show)}>
              <Icon name="eye" size={22} />
            </button>
          </span>
        </div>
        {error && <div className="login-error" role="alert"><Icon name="warn" size={18} />{error}</div>}
        <button type="submit" className="btn btn-primary login-btn" disabled={state === 'checking' || state === 'ok'}>
          {state === 'ok' && <Icon name="check" size={18} />}
          <span>{state === 'ok' ? 'Opening…' : state === 'checking' ? 'Checking…' : 'Open HQ'}</span>
        </button>
      </form>
    </div>
  )
}
