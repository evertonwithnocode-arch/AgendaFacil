import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, CalendarCheck, Check, Command, LoaderCircle, ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { publicAppUrl } from '../config/urls'
import { useAuth } from '../contexts/AuthContext'

type Mode = 'login' | 'signup' | 'reset' | 'update-password'

export function LoginPage() {
  const navigate = useNavigate()
  const { user, recoveryInProgress, clearRecovery } = useAuth()
  const recoveryHash = typeof window !== 'undefined' && new URLSearchParams(window.location.hash.slice(1)).get('type') === 'recovery'
  const [recovering, setRecovering] = useState(recoveryHash || recoveryInProgress)
  const [mode, setMode] = useState<Mode>(recoveryHash || recoveryInProgress ? 'update-password' : 'login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (recoveryInProgress) {
      setRecovering(true)
      setMode('update-password')
      setMessage('Crie uma nova senha para sua conta.')
    }
  }, [recoveryInProgress])

  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange(event => {
      if (event === 'PASSWORD_RECOVERY') {
        setRecovering(true)
        setMode('update-password')
        setMessage('Crie uma nova senha para sua conta.')
        setError('')
      }
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (user && !recovering) navigate('/', { replace: true })
  }, [user, recovering, navigate])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      if (!supabase) throw new Error('Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY para conectar seu projeto Supabase.')
      if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: name }, emailRedirectTo: `${publicAppUrl}/login` } })
        if (error) throw error
        setMessage('Conta criada! Verifique seu e-mail para confirmar o cadastro.')
      } else if (mode === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${publicAppUrl}/login` })
        if (error) throw error
        setMessage('Enviamos um link de redefinição para seu e-mail.')
      } else if (mode === 'update-password') {
        const { error } = await supabase.auth.updateUser({ password })
        if (error) throw error
        setPassword('')
        clearRecovery()
        setRecovering(false)
        navigate('/', { replace: true })
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível concluir a solicitação.')
    } finally {
      setBusy(false)
    }
  }

  const title = mode === 'signup' ? 'Crie sua conta' : mode === 'reset' ? 'Recuperar senha' : mode === 'update-password' ? 'Criar nova senha' : 'Acesse sua conta'
  const description = mode === 'signup' ? 'Comece seu teste grátis de 5 dias.' : mode === 'reset' ? 'Vamos enviar um link para seu e-mail.' : mode === 'update-password' ? 'Escolha uma senha nova para continuar.' : 'Entre para continuar gerenciando seu negócio.'

  return <div className="min-h-screen bg-white lg:grid lg:grid-cols-[1fr_1fr]">
    <section className="relative hidden overflow-hidden bg-[#151629] p-12 text-white lg:flex lg:flex-col lg:justify-between xl:p-16">
      <div className="absolute -right-24 top-28 h-80 w-80 rounded-full bg-brand/30 blur-[100px]" />
      <div className="absolute -bottom-32 -left-12 h-96 w-96 rounded-full bg-indigo-500/20 blur-[100px]" />
      <Link to="/login" className="relative flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-2xl bg-brand"><Command size={20} /></span><span className="display text-xl font-extrabold">Agenda <span className="text-violet-300">Fácil</span></span></Link>
      <div className="relative max-w-lg"><div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-semibold text-violet-200"><SparklesIcon />Gestão que simplifica seu dia</div><h1 className="display text-5xl font-extrabold leading-[1.12] tracking-[-.04em]">Mais tempo para cuidar do seu <span className="text-violet-300">negócio.</span></h1><p className="mt-5 max-w-md text-[15px] leading-7 text-slate-300">Sua agenda, seus clientes e seu crescimento em um só lugar.</p><div className="mt-9 space-y-4">{['Agendamentos online 24 horas', 'Controle completo da sua operação', 'Experiência simples para seus clientes'].map(item => <div key={item} className="flex items-center gap-3 text-sm text-slate-200"><span className="grid h-6 w-6 place-items-center rounded-full bg-emerald-400/15 text-emerald-300"><Check size={13} /></span>{item}</div>)}</div></div>
      <div className="relative flex items-center gap-3 text-xs text-slate-400"><ShieldCheck size={17} className="text-emerald-300" />Seus dados protegidos com segurança</div>
    </section>

    <section className="flex min-h-screen items-center justify-center px-5 py-12"><div className="w-full max-w-[400px]">
      <div className="mb-9 flex items-center gap-3 lg:hidden"><span className="grid h-10 w-10 place-items-center rounded-2xl bg-brand text-white"><Command size={19} /></span><span className="display text-xl font-extrabold">Agenda <span className="text-brand">Fácil</span></span></div>
      <div className="mb-8"><div className="mb-2 text-xs font-bold uppercase tracking-[.14em] text-brand">{mode === 'signup' ? 'Comece agora' : mode === 'update-password' ? 'Proteja sua conta' : 'Bem-vindo de volta'}</div><h2 className="display text-[30px] font-extrabold tracking-tight text-slate-900">{title}</h2><p className="mt-2 text-sm text-slate-500">{description}</p></div>
      <form onSubmit={submit} className="space-y-4">
        {mode === 'signup' && <Field label="Nome completo"><input required autoComplete="name" value={name} onChange={event => setName(event.target.value)} placeholder="Como podemos te chamar?" className="field" /></Field>}
        {(mode === 'login' || mode === 'signup' || mode === 'reset') && <Field label="E-mail"><input required type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="voce@exemplo.com" className="field" /></Field>}
        {(mode === 'login' || mode === 'signup' || mode === 'update-password') && <Field label={mode === 'update-password' ? 'Nova senha' : 'Senha'}><input required minLength={6} type="password" autoComplete={mode === 'signup' || mode === 'update-password' ? 'new-password' : 'current-password'} value={password} onChange={event => setPassword(event.target.value)} placeholder="Mínimo de 6 caracteres" className="field" /></Field>}
        {mode === 'login' && <div className="-mt-1 text-right"><button type="button" onClick={() => { setMode('reset'); setError(''); setMessage('') }} className="text-xs font-semibold text-brand hover:underline">Esqueceu a senha?</button></div>}
        {error && <div className="rounded-xl bg-rose-50 p-3 text-xs leading-5 text-rose-700">{error}</div>}
        {message && <div className="rounded-xl bg-emerald-50 p-3 text-xs leading-5 text-emerald-700">{message}</div>}
        <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-bold text-white shadow-lg shadow-violet-200 transition hover:bg-violet-700 disabled:opacity-60">{busy ? <LoaderCircle size={17} className="animate-spin" /> : null}{mode === 'signup' ? 'Criar conta' : mode === 'reset' ? 'Enviar link' : mode === 'update-password' ? 'Salvar nova senha' : 'Entrar'}{!busy && <ArrowRight size={16} />}</button>
      </form>
      {(mode === 'login' || mode === 'signup') && <p className="mt-7 text-center text-sm text-slate-500">{mode === 'signup' ? 'Já tem uma conta?' : 'Ainda não tem uma conta?'} <button onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(''); setMessage('') }} className="font-bold text-brand hover:underline">{mode === 'signup' ? 'Fazer login' : 'Comece grátis'}</button></p>}
      {(mode === 'reset' || mode === 'update-password') && <p className="mt-7 text-center text-sm text-slate-500"><button onClick={() => { clearRecovery(); setRecovering(false); setMode('login'); setError(''); setMessage('') }} className="font-bold text-brand hover:underline">Voltar ao login</button></p>}
      <div className="mt-8 flex items-center justify-center gap-2 text-[11px] text-slate-400"><CalendarCheck size={14} />Feito para negócios que vivem de agenda</div>
    </div></section>
  </div>
}

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-700">{label}</span>{children}</label> }
function SparklesIcon() { return <span className="text-sm">✦</span> }
