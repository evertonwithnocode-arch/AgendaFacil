import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { Activity, CalendarDays, ChevronDown, CircleHelp, Command, LayoutDashboard, LogOut, Menu, Scissors, ShieldCheck, Sparkles, Store, X } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../lib/supabase'

const links = [
  { to: '/', label: 'Visão geral', icon: LayoutDashboard },
  { to: '/agendamentos', label: 'Agendamentos', icon: CalendarDays },
  { to: '/servicos', label: 'Serviços', icon: Scissors },
  { to: '/estabelecimento', label: 'Estabelecimento', icon: Store },
]
const titles: Record<string, string> = { '/': 'Visão geral', '/agendamentos': 'Agendamentos', '/servicos': 'Serviços', '/estabelecimento': 'Meu estabelecimento', '/planos': 'Planos', '/admin': 'Super Admin' }

export function AppShell() {
  const { user, signOut } = useAuth()
  const loc = useLocation()
  const [admin, setAdmin] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const profileMenuRef = useRef<HTMLDivElement>(null)
  const profileDropdownRef = useRef<HTMLDivElement>(null)
  const [profileMenuPosition, setProfileMenuPosition] = useState({ top: 80, left: 8 })

  useEffect(() => {
    let live = true
    async function load() {
      if (!supabase || !user) return
      const { data } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
      if (live) setAdmin(data?.role === 'admin')
    }
    void load()
    return () => { live = false }
  }, [user])

  useEffect(() => { setMenuOpen(false); setProfileMenuOpen(false) }, [loc.pathname])
  useEffect(() => {
    if (!menuOpen) return
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenuOpen(false) }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [menuOpen])
  useEffect(() => {
    if (!profileMenuOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setProfileMenuOpen(false) }
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !profileMenuRef.current?.contains(event.target) && !profileDropdownRef.current?.contains(event.target)) setProfileMenuOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    document.addEventListener('pointerdown', closeOnOutsideClick)
    return () => {
      window.removeEventListener('keydown', closeOnEscape)
      document.removeEventListener('pointerdown', closeOnOutsideClick)
      document.body.style.overflow = previousOverflow
    }
  }, [profileMenuOpen])
  useLayoutEffect(() => {
    if (!profileMenuOpen) return
    const placeDropdown = () => {
      const anchor = profileMenuRef.current?.getBoundingClientRect()
      const dropdown = profileDropdownRef.current?.getBoundingClientRect()
      if (!anchor || !dropdown) return
      const margin = 8
      const left = Math.max(margin, Math.min(anchor.right - dropdown.width, window.innerWidth - dropdown.width - margin))
      let top = anchor.bottom + margin
      if (top + dropdown.height > window.innerHeight - margin) top = Math.max(margin, anchor.top - dropdown.height - margin)
      setProfileMenuPosition({ top, left })
    }
    placeDropdown()
    window.addEventListener('resize', placeDropdown)
    window.addEventListener('scroll', placeDropdown, true)
    return () => {
      window.removeEventListener('resize', placeDropdown)
      window.removeEventListener('scroll', placeDropdown, true)
    }
  }, [profileMenuOpen, admin, user?.email])

  const navigation = <>
    <div className="mt-9 px-3 text-[10px] font-bold uppercase tracking-[.16em] text-slate-400">Menu principal</div>
    <nav className="mt-3 space-y-1">{links.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition ${isActive ? 'bg-violet-50 text-brand' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900'}`}><Icon size={17} strokeWidth={1.8} />{label}{label === 'Agendamentos' && <span className="ml-auto rounded-md bg-violet-100 px-1.5 py-0.5 text-[10px] text-brand">Hoje</span>}</NavLink>)}</nav>
    <div className="mt-8 px-3 text-[10px] font-bold uppercase tracking-[.16em] text-slate-400">Conta</div>
    <NavLink to="/planos" className={({ isActive }) => `mt-3 flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-semibold ${isActive ? 'bg-violet-50 text-brand' : 'text-slate-500 hover:bg-slate-50'}`}><Sparkles size={17} />Plano e cobrança</NavLink>
    {admin && <NavLink to="/admin" className={({ isActive }) => `mt-2 flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-semibold ${isActive ? 'bg-violet-50 text-brand' : 'text-slate-500 hover:bg-slate-50'}`}><ShieldCheck size={17} />Super Admin</NavLink>}
  </>

  const brand = <div className="flex items-center gap-3 px-2"><div className="grid h-10 w-10 place-items-center rounded-2xl bg-brand text-white shadow-lg shadow-violet-200"><Command size={20} /></div><div><div className="display text-[18px] font-extrabold tracking-tight">agenda <span className="text-brand">fácil</span></div><div className="text-[10px] font-semibold uppercase tracking-[.17em] text-slate-400">gestão inteligente</div></div></div>
  const accountActions = <>
    <div className="mt-auto rounded-2xl bg-[#f6f4ff] p-4"><div className="flex items-center gap-2 text-xs font-bold text-slate-800"><Activity size={15} className="text-brand" />Seu espaço está pronto</div><p className="mt-2 text-[11px] leading-5 text-slate-500">Compartilhe seu link e receba agendamentos a qualquer hora.</p><NavLink to="/estabelecimento" className="mt-3 flex items-center justify-center rounded-lg bg-white px-3 py-2 text-xs font-bold text-brand shadow-sm">Configurar página</NavLink></div>
    <button onClick={() => void signOut()} className="mt-4 flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-500 hover:bg-slate-50"><LogOut size={16} />Sair da conta</button>
  </>

  const profileDropdown = profileMenuOpen ? createPortal(<div ref={profileDropdownRef} role="menu" style={{ position: 'fixed', top: profileMenuPosition.top, left: profileMenuPosition.left }} className="z-[100] max-h-[calc(100dvh-16px)] w-[min(16rem,calc(100vw-1rem))] overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-2 shadow-xl"><div className="border-b border-slate-100 px-3 py-3"><div className="truncate text-sm font-bold text-slate-800">{(user?.user_metadata?.full_name as string | undefined) ?? 'Minha conta'}</div><div className="mt-1 truncate text-xs text-slate-500">{user?.email}</div></div><NavLink role="menuitem" to="/planos" className="mt-2 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-violet-50 hover:text-brand"><Sparkles size={16} />Plano e cobrança</NavLink>{admin && <NavLink role="menuitem" to="/admin" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-violet-50 hover:text-brand"><ShieldCheck size={16} />Super Admin</NavLink>}<button role="menuitem" type="button" onClick={() => { setProfileMenuOpen(false); void signOut() }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-slate-600 hover:bg-slate-50"><LogOut size={16} />Sair da conta</button></div>, document.body) : null

  return <div className="min-h-screen">
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-[248px] flex-col border-r border-slate-200/70 bg-white px-4 py-5 lg:flex">{brand}{navigation}{accountActions}</aside>

    {menuOpen && <div className="fixed inset-0 z-40 lg:hidden" role="presentation">
      <button aria-label="Fechar menu" className="absolute inset-0 bg-slate-900/40" onClick={() => setMenuOpen(false)} />
      <aside id="mobile-navigation" aria-label="Navegação principal" className="absolute inset-y-0 left-0 flex w-[min(300px,85vw)] flex-col overflow-y-auto border-r border-slate-200 bg-white px-4 py-5 shadow-2xl">
        <div className="flex items-center justify-between">{brand}<button aria-label="Fechar menu" onClick={() => setMenuOpen(false)} className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><X size={19} /></button></div>
        {navigation}{accountActions}
      </aside>
    </div>}

    <main className="lg:pl-[248px]"><header className="sticky top-0 z-10 flex h-[72px] items-center justify-between border-b border-slate-200/70 bg-white/90 px-4 backdrop-blur-md md:px-9">
      <div className="flex min-w-0 items-center gap-3"><button aria-label="Abrir menu" aria-expanded={menuOpen} aria-controls="mobile-navigation" onClick={() => setMenuOpen(true)} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 lg:hidden"><Menu size={19} /></button><div className="min-w-0"><div className="truncate text-[11px] font-medium text-slate-400">Agenda Fácil <span className="px-1">/</span> <span className="text-slate-600">{titles[loc.pathname] ?? 'Painel'}</span></div><div className="mt-1 truncate text-sm font-bold text-slate-900">{titles[loc.pathname] ?? 'Painel'}</div></div></div>
      <div className="flex shrink-0 items-center gap-3"><button className="hidden rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-500 sm:flex sm:items-center sm:gap-2"><CircleHelp size={15} />Ajuda</button><div className="hidden h-8 w-px bg-slate-200 sm:block" /><div className="relative" ref={profileMenuRef}><button type="button" aria-label="Abrir menu da conta" aria-haspopup="menu" aria-expanded={profileMenuOpen} onClick={() => setProfileMenuOpen(open => !open)} className="flex items-center gap-2 rounded-xl py-1"><div className="grid h-9 w-9 place-items-center rounded-full bg-amber-100 text-xs font-bold text-amber-800">{(user?.user_metadata?.full_name as string | undefined)?.slice(0, 1) ?? user?.email?.slice(0, 1).toUpperCase()}</div><div className="hidden text-left sm:block"><div className="max-w-32 truncate text-xs font-bold text-slate-800">{(user?.user_metadata?.full_name as string | undefined) ?? 'Minha conta'}</div><div className="text-[10px] text-slate-400">Administrador</div></div><ChevronDown size={14} className={`text-slate-400 transition-transform ${profileMenuOpen ? 'rotate-180' : ''}`} /></button></div></div>
    </header><div className="mx-auto max-w-[1440px] p-4 md:p-9"><Outlet /></div></main>{profileDropdown}
  </div>
}
