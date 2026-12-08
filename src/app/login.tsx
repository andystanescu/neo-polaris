import { useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, FormEvent } from 'react'
import { PasswordInput, TextInput } from './form-fields.tsx'
import { PolarisCompass } from './polaris-compass.tsx'
import { previewNavigator } from './preview-session.ts'
import { useToast } from './toast.tsx'

type LoginField = 'email' | 'password'
type Errors = Partial<Record<LoginField, string>>
type SignInStatus = 'idle' | 'pending' | 'rejected' | 'handoff'
type CompassOrigin = CSSProperties & {
  '--login-compass-x': string
  '--login-compass-y': string
  '--login-compass-scale': number
}

function fieldError(field: LoginField, value: string) {
  if (field === 'email') {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
      ? undefined : 'Enter a full email address, like name@company.com.'
  }
  return value.length ? undefined : 'Enter your password.'
}

async function previewSignIn(email: string, password: string) {
  await new Promise(resolve => window.setTimeout(resolve, 850))
  return email === previewNavigator.email && password === 'polaris-preview'
}

export function Login({ onComplete, logo }: { onComplete: () => void; logo?: { src: string; alt: string; mode: 'light' | 'dark' } | undefined }) {
  const toast = useToast()
  const [errors, setErrors] = useState<Errors>({})
  const [revealed, setRevealed] = useState(false)
  const [status, setStatus] = useState<SignInStatus>('idle')
  const [compassOrigin, setCompassOrigin] = useState<CompassOrigin>()
  const emailInput = useRef<HTMLInputElement>(null)
  const passwordInput = useRef<HTMLInputElement>(null)
  const compassMark = useRef<SVGSVGElement>(null)
  const attempted = useRef(false)
  const pending = useRef(false)
  const handingOff = status === 'handoff'
  const busy = status === 'pending' || handingOff

  useLayoutEffect(() => {
    if (status === 'rejected') passwordInput.current?.focus()
  }, [status])

  function revalidate(field: LoginField, value: string) {
    if (!attempted.current) return
    const error = fieldError(field, value)
    setErrors(current => {
      if (error) return { ...current, [field]: error }
      const next = { ...current }
      delete next[field]
      return next
    })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current || !emailInput.current || !passwordInput.current) return

    const email = emailInput.current.value.trim().toLowerCase()
    const password = passwordInput.current.value
    emailInput.current.value = email
    attempted.current = true

    const emailError = fieldError('email', email)
    const passwordError = fieldError('password', password)
    setErrors({
      ...(emailError && { email: emailError }),
      ...(passwordError && { password: passwordError }),
    })
    if (emailError || passwordError) {
      setStatus('idle')
      if (emailError) emailInput.current.focus()
      else passwordInput.current.focus()
      return
    }

    pending.current = true
    setRevealed(false)
    setStatus('pending')
    const accepted = await previewSignIn(email, password)
    if (passwordInput.current) passwordInput.current.value = ''
    if (!accepted) {
      pending.current = false
      setStatus('rejected')
      return
    }

    const mark = compassMark.current?.getBoundingClientRect()
    if (mark) {
      setCompassOrigin({
        '--login-compass-x': `${mark.left + mark.width / 2 - window.innerWidth / 2}px`,
        '--login-compass-y': `${mark.top + mark.height / 2 - window.innerHeight / 2}px`,
        '--login-compass-scale': mark.width / (Math.min(window.innerWidth, window.innerHeight) / 4),
      })
    }
    setStatus('handoff')
  }

  return (
    <main className="login" aria-labelledby="login-heading" data-handoff={handingOff || undefined}>
      <aside className="login-brand" aria-label="About Polaris">
        <div className="login-wordmark">
          {logo ? <span className="branding-login-logo" data-mode={logo.mode}><img className="branding-artwork" src={logo.src} alt={logo.alt} /></span>
            : <><PolarisCompass ref={compassMark} /><div><strong>Polaris</strong><span>by ConScept</span></div></>}
        </div>
        <div className="login-purpose">
          <p>A reference point for your design system.</p>
          <p>Polaris keeps your tokens, components and patterns in one place, checked for accessibility and versioned before anything ships.</p>
        </div>
      </aside>
      <div className="login-area" inert={handingOff}>
        <form className="login-card" aria-labelledby="login-heading" aria-busy={busy} noValidate onSubmit={handleSubmit}>
          <header className="login-heading">
            <h1 id="login-heading">Sign in to Polaris</h1>
            <p>Use the email your workspace invited you with.</p>
          </header>
          {status === 'rejected' && (
            <div className="login-alert" role="alert">
              <span className="form-icon form-icon-alert" aria-hidden="true" />
              <div>
                <strong>That email and password don't match</strong>
                <p>Check both and try again, or reset your password.</p>
              </div>
            </div>
          )}
          <div className="login-fields">
            <TextInput label="Email" name="email" type="email" placeholder="name@company.com"
              ref={emailInput} required autoFocus autoComplete="username" disabled={busy}
              error={errors.email} onBlur={event => { if (!pending.current) revalidate('email', event.currentTarget.value) }} />
            <div className="login-password-group">
              <PasswordInput label="Password" name="password" placeholder="Enter your password"
                ref={passwordInput} required disabled={busy} error={errors.password}
                revealed={revealed} onReveal={() => setRevealed(value => !value)}
                onBlur={event => { if (!pending.current) revalidate('password', event.currentTarget.value) }} />
              <button className="login-recovery" type="button" disabled={busy}
                onClick={() => toast.show({ tone: 'info', title: 'Password reset is unavailable',
                  message: 'This preview uses a local account.' })}>Forgot password?</button>
            </div>
          </div>
          <button className="login-submit" type="submit" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
          <p className="login-invitation">No account yet? Ask a Polaris admin in your workspace to invite you.</p>
        </form>
        <span className="sr-only" role="status">{busy ? 'Signing in…' : ''}</span>
      </div>
      <p className="login-brand-footer">Polaris v{__POLARIS_VERSION__} · by ConScept</p>
      {handingOff && (
        <div className="login-handoff" style={compassOrigin} role="status">
          <span className="sr-only">Opening Polaris…</span>
          <PolarisCompass onAnimationEnd={event => {
            if (event.animationName === 'login-needle-turn' || event.animationName === 'login-compass-settle') {
              onComplete()
            }
          }} />
        </div>
      )}
    </main>
  )
}
