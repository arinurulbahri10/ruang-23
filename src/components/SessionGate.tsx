import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { LockKeyhole, ShieldCheck } from 'lucide-react'
import { isSupabaseConfigured, supabase } from '../lib/supabase'

type Props = { children: ReactNode }

export default function SessionGate({ children }: Props) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setLoading(false)
    })

    return () => listener.subscription.unsubscribe()
  }, [])

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    setError('')
    setSubmitting(true)
    const { error: loginError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (loginError) setError('Email atau kata sandi tidak sesuai, atau akun belum diaktifkan.')
    setSubmitting(false)
  }

  if (loading) {
    return <main className="auth-screen"><div className="auth-card"><span className="brand-mark">23</span><p>Memeriksa sesi pengurus…</p></div></main>
  }

  if (!isSupabaseConfigured || !supabase) {
    return <main className="auth-screen">
      <section className="auth-card">
        <span className="brand-mark">23</span>
        <p className="auth-eyebrow">RUANG 23 · RT 02 RW 03</p>
        <h1>Portal sedang disiapkan</h1>
        <p className="auth-description">Koneksi Supabase belum dikonfigurasi pada environment aplikasi ini. Login akan tersedia setelah URL project dan publishable key dipasang.</p>
        <div className="auth-notice"><LockKeyhole size={17} /><span>Pendaftaran publik dinonaktifkan. Akun pengurus dibuat secara manual oleh administrator.</span></div>
      </section>
    </main>
  }

  if (!session) {
    return <main className="auth-screen">
      <section className="auth-card">
        <span className="brand-mark">23</span>
        <p className="auth-eyebrow">RT 02 · RW 03</p>
        <h1>Selamat datang kembali</h1>
        <p className="auth-description">Masuk menggunakan akun pengurus RUANG 23.</p>
        <form className="auth-form" onSubmit={handleLogin}>
          <label htmlFor="login-email">Email pengurus</label>
          <input id="login-email" type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} placeholder="nama@email.com" required />
          <label htmlFor="login-password">Kata sandi</label>
          <input id="login-password" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Masukkan kata sandi" required />
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="auth-submit" type="submit" disabled={submitting}>{submitting ? 'Memeriksa…' : 'Masuk ke Portal'}</button>
        </form>
        <div className="auth-notice"><ShieldCheck size={17} /><span>Akses terbatas untuk akun pengurus yang dibuat oleh administrator. Tidak ada pendaftaran umum.</span></div>
      </section>
      <p className="auth-footer">RUANG 23 <span>·</span> Administrasi & Keuangan RT</p>
    </main>
  }

  return <>{children}</>
}
