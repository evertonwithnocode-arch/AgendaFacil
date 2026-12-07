import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, CalendarDays, Check, Clock3, Command, LoaderCircle, MapPin, Phone } from 'lucide-react'
import { createPublicAppointment, getPublicSlots } from '../services/appointments'
import { supabase } from '../lib/supabase'
import type { Establishment, Service } from '../types/database'
import { formatBrazilianPhone } from '../utils/phone'

type Step = 1 | 2 | 3
const weekdays = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom']
const money = (cents: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100)
const dateInput = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

export function BookingPage() {
  const { slug = '' } = useParams()
  const [biz, setBiz] = useState<Establishment | null>(null)
  const [services, setServices] = useState<Service[]>([])
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [day, setDay] = useState(() => new Date())
  const [slots, setSlots] = useState<string[]>([])
  const [slot, setSlot] = useState('')
  const [step, setStep] = useState<Step>(1)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [confirmationEmailSent, setConfirmationEmailSent] = useState(false)

  const selectedServices = useMemo(() => selectedIds.map(id => services.find(service => service.id === id)).filter((service): service is Service => Boolean(service)), [selectedIds, services])
  const durationMinutes = selectedServices.reduce((sum, service) => sum + service.duration_minutes, 0)
  const bufferMinutes = selectedServices.at(-1)?.buffer_minutes ?? 0
  const totalPrice = selectedServices.reduce((sum, service) => sum + service.price_cents, 0)
  const combinedService = useMemo<Service | null>(() => selectedServices.length ? { ...selectedServices[0], duration_minutes: durationMinutes, buffer_minutes: bufferMinutes } : null, [selectedServices, durationMinutes, bufferMinutes])
  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return d }), [])

  useEffect(() => {
    let live = true
    async function load() {
      if (!supabase) { setError('O sistema de agendamento ainda não está conectado.'); setLoading(false); return }
      const { data, error } = await supabase.from('establishments').select('*').eq('slug', slug).maybeSingle()
      if (error || !data) { if (live) { setError(error?.message ?? 'Estabelecimento não encontrado.'); setLoading(false) } return }
      const { data: svc, error: svcError } = await supabase.from('services').select('*').eq('establishment_id', data.id).eq('active', true).order('name')
      if (live) { setBiz(data as Establishment); setServices((svc ?? []) as Service[]); if (svcError) setError(svcError.message); setLoading(false) }
    }
    void load()
    return () => { live = false }
  }, [slug])

  useEffect(() => {
    let live = true
    async function load() {
      if (!biz || !combinedService) { setSlots([]); setSlot(''); return }
      try { const result = await getPublicSlots(biz.id, combinedService, day); if (live) { setSlots(result); setSlot(''); setError('') } }
      catch (e) { if (live) setError(e instanceof Error ? e.message : 'Falha ao buscar horários.') }
    }
    void load()
    return () => { live = false }
  }, [biz, combinedService, day])

  function toggleService(id: string) {
    setSelectedIds(current => current.includes(id) ? current.filter(x => x !== id) : [...current, id])
    setError('')
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!biz || !selectedServices.length || !slot) return
    setBusy(true); setError('')
    try {
      const result = await createPublicAppointment({ establishmentId: biz.id, serviceIds: selectedServices.map(service => service.id), name, phone, email, startsAt: slot })
      setConfirmationEmailSent(result.emailSent)
      setDone(true)
    } catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível concluir seu agendamento. Tente outro horário.') }
    finally { setBusy(false) }
  }

  if (loading) return <div className="grid min-h-screen place-items-center text-sm text-slate-400">Carregando página…</div>
  if (done) return <div className="grid min-h-screen place-items-center bg-[#f7f8fc] p-5"><div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-soft"><span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-emerald-600"><Check size={26}/></span><h1 className="display mt-5 text-2xl font-extrabold">Horário solicitado!</h1><p className="mt-2 text-sm leading-6 text-slate-500">Seu pedido para {selectedServices.map(service => service.name).join(' + ')} foi enviado para {biz?.name}. Aguarde a confirmação.</p><div className="mt-5 rounded-xl bg-slate-50 p-4 text-xs text-slate-600">{new Date(slot).toLocaleString('pt-BR', { dateStyle: 'full', timeStyle: 'short' })}</div><p className={`mt-4 text-xs ${confirmationEmailSent?'text-emerald-700':'text-amber-700'}`}>{confirmationEmailSent?`Enviamos uma cópia da solicitação para ${email}.`:'Não foi possível enviar o e-mail. Entre em contato diretamente com o estabelecimento para confirmar o pedido.'}</p></div></div>

  return <div className="min-h-screen bg-[#f7f8fc]"><header className="border-b border-slate-200 bg-white"><div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4"><div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-xl bg-brand text-white"><Command size={16}/></span><span className="display font-extrabold">agenda<span className="text-brand"> fácil</span></span></div><span className="text-[11px] font-semibold text-slate-400">Agendamento online</span></div></header>
    <main className="mx-auto max-w-5xl px-4 py-8 md:px-5 md:py-12">{biz && <div className="relative mb-7 overflow-hidden rounded-2xl bg-[#17172b] p-6 text-white md:p-8">{biz.cover_url&&<img src={biz.cover_url} alt="" className="absolute inset-0 h-full w-full object-cover"/>}<div className="absolute inset-0 bg-gradient-to-r from-[#17172b]/55 via-[#17172b]/20 to-transparent"/><div className="relative z-10"><div className="flex items-center gap-4">{biz.logo_url&&<img src={biz.logo_url} alt={`Logotipo de ${biz.name}`} className="h-14 w-14 rounded-xl border border-white/20 bg-white/10 object-cover"/>}<div><div className="text-[10px] font-bold uppercase tracking-[.16em] text-violet-300">Agende seu horário</div><h1 className="display mt-2 text-2xl font-extrabold md:text-3xl">{biz.name}</h1></div></div>{biz.description && <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">{biz.description}</p>}<div className="mt-4 flex flex-wrap gap-4 text-[11px] text-slate-300">{biz.address && <span className="flex items-center gap-1.5"><MapPin size={13}/>{biz.address}</span>}{biz.phone && <span className="flex items-center gap-1.5"><Phone size={13}/>{biz.phone}</span>}</div></div></div>}
      {error && !biz ? <div className="rounded-xl bg-rose-50 p-5 text-sm text-rose-700">{error}</div> : <div className="grid min-w-0 gap-5 lg:grid-cols-[1fr_320px]"><section className="min-w-0 rounded-2xl border border-slate-200/70 bg-white p-5 shadow-soft md:p-7"><div className="mb-6 flex min-w-0 items-center gap-2">{[1, 2, 3].map(n => <div key={n} className="flex min-w-0 flex-1 items-center gap-2"><span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[11px] font-bold ${step >= n ? 'bg-brand text-white' : 'bg-slate-100 text-slate-400'}`}>{step > n ? <Check size={13}/> : n}</span><span className={`hidden text-[11px] font-bold sm:block ${step >= n ? 'text-slate-700' : 'text-slate-400'}`}>{n === 1 ? 'Serviços' : n === 2 ? 'Data e horário' : 'Seus dados'}</span>{n < 3 && <span className="h-px min-w-0 flex-1 bg-slate-200"/>}</div>)}</div>
        {step === 1 && <><h2 className="display text-lg font-extrabold">Escolha seus serviços</h2><p className="mt-1 text-xs text-slate-500">Você pode selecionar mais de um; os atendimentos serão feitos em sequência.</p><div className="mt-5 space-y-3">{services.map(service => { const selected = selectedIds.includes(service.id); return <button key={service.id} onClick={() => toggleService(service.id)} className={`flex w-full items-center gap-3 rounded-xl border p-4 text-left transition ${selected ? 'border-brand bg-violet-50/60 ring-1 ring-brand' : 'border-slate-200 hover:border-violet-300'}`}><span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${selected ? 'bg-brand text-white' : 'bg-violet-100 text-brand'}`}>{selected ? <Check size={17}/> : <Clock3 size={17}/>}</span><span className="min-w-0 flex-1"><span className="block text-xs font-bold text-slate-800">{service.name}</span><span className="mt-1 block text-[11px] text-slate-400">{service.duration_minutes} min{service.description ? ` · ${service.description}` : ''}</span></span><span className="text-sm font-extrabold text-slate-800">{money(service.price_cents)}</span></button> })}</div>{services.length === 0 && <div className="mt-5 rounded-xl bg-slate-50 p-5 text-center text-xs text-slate-500">Este estabelecimento ainda não publicou serviços.</div>}<button disabled={!selectedServices.length} onClick={() => setStep(2)} className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-3 text-xs font-bold text-white disabled:opacity-40">Continuar <ArrowRight size={15}/></button></>}
        {step === 2 && <div className="min-w-0"><button onClick={() => setStep(1)} className="mb-4 flex items-center gap-1 text-xs font-bold text-slate-500"><ArrowLeft size={14}/>Voltar</button><h2 className="display text-lg font-extrabold">Escolha data e horário</h2><div aria-label="Dias disponíveis; deslize para os lados" className="mt-5 flex min-w-0 touch-pan-x snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-contain pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">{days.map(d => <button key={dateInput(d)} onClick={() => setDay(d)} className={`min-w-[61px] shrink-0 snap-start rounded-xl border px-2 py-3 ${dateInput(day) === dateInput(d) ? 'border-brand bg-brand text-white' : 'border-slate-200 text-slate-600'}`}><span className="block text-[10px] font-semibold opacity-75">{weekdays[(d.getDay() + 6) % 7]}</span><span className="display mt-1 block text-base font-extrabold">{d.getDate()}</span><span className="block text-[10px] opacity-75">{d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}</span></button>)}</div><div className="mt-5 flex items-center gap-2 text-xs font-bold text-slate-700"><Clock3 size={15} className="text-brand"/>Horários disponíveis</div>{error && <div className="mt-3 rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}{slots.length ? <div className="mt-3 grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">{slots.map(s => <button key={s} onClick={() => setSlot(s)} className={`min-w-0 rounded-lg border py-2.5 text-xs font-bold ${slot === s ? 'border-brand bg-violet-50 text-brand' : 'border-slate-200 text-slate-600 hover:border-brand'}`}>{new Date(s).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</button>)}</div> : <div className="mt-3 rounded-xl bg-slate-50 p-4 text-xs text-slate-500">Sem horários disponíveis para essa data e duração total.</div>}<button disabled={!slot} onClick={() => setStep(3)} className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-3 text-xs font-bold text-white disabled:opacity-40">Continuar <ArrowRight size={15}/></button></div>}
        {step === 3 && <><button onClick={() => setStep(2)} className="mb-4 flex items-center gap-1 text-xs font-bold text-slate-500"><ArrowLeft size={14}/>Voltar</button><h2 className="display text-lg font-extrabold">Seus dados</h2><p className="mt-1 text-xs text-slate-500">Precisamos desses dados para confirmar seu horário.</p><form onSubmit={submit} className="mt-5 space-y-4"><Field label="Nome completo"><input required autoComplete="name" className="field" value={name} onChange={e => setName(e.target.value)} placeholder="Seu nome"/></Field><Field label="Telefone / WhatsApp"><input required type="tel" inputMode="numeric" maxLength={16} autoComplete="tel" className="field" value={phone} onChange={e => setPhone(formatBrazilianPhone(e.target.value))} placeholder="(11) 99999-9999"/></Field><Field label="E-mail"><input required type="email" autoComplete="email" className="field" value={email} onChange={e => setEmail(e.target.value)} placeholder="voce@exemplo.com"/></Field>{error && <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}<button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-3 text-xs font-bold text-white disabled:opacity-60">{busy ? <LoaderCircle size={15} className="animate-spin"/> : <Check size={15}/>}Confirmar agendamento</button></form></>}
      </section><aside className="h-fit rounded-2xl border border-slate-200/70 bg-white p-5 shadow-soft"><h3 className="text-xs font-extrabold">Resumo do agendamento</h3>{selectedServices.length ? <><div className="mt-4 space-y-3 border-b border-slate-100 pb-4">{selectedServices.map(service => <div key={service.id} className="flex justify-between gap-3 text-xs"><span className="font-bold text-slate-800">{service.name}<span className="ml-2 font-normal text-slate-400">{service.duration_minutes} min</span></span><span className="font-semibold text-slate-700">{money(service.price_cents)}</span></div>)}</div>{slot && <div className="border-b border-slate-100 py-4 text-xs text-slate-600"><div className="flex items-center gap-2"><CalendarDays size={14} className="text-brand"/>{new Date(slot).toLocaleDateString('pt-BR', { dateStyle: 'long' })}</div><div className="mt-2 flex items-center gap-2"><Clock3 size={14} className="text-brand"/>{new Date(slot).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</div></div>}<div className="flex justify-between pt-4 text-xs"><span className="text-slate-500">Duração total · total</span><span className="font-extrabold text-slate-900">{durationMinutes} min · {money(totalPrice)}</span></div></> : <p className="mt-3 text-xs text-slate-400">Selecione um ou mais serviços para ver o resumo.</p>}<div className="mt-5 rounded-xl bg-emerald-50 p-3 text-[10px] leading-5 text-emerald-800">Agendamento sujeito à confirmação do estabelecimento.</div></aside></div>}
      <div className="mt-8 text-center text-[10px] text-slate-400">Agendamento online por <span className="font-bold text-slate-500">Agenda Fácil</span></div></main></div>
}

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-700">{label}</span>{children}</label> }
