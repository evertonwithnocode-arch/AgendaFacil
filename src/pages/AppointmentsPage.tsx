import { useEffect, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, Pencil, Phone, Plus, X } from 'lucide-react'
import { Button, Card, Loading, Notice, PageTitle } from '../components/ui'
import { useEstablishment } from '../hooks/useEstablishment'
import { supabase } from '../lib/supabase'
import { updateAppointment } from '../services/appointments'
import { formatBrazilianPhone } from '../utils/phone'
import type { Appointment, Service } from '../types/database'

const labels: Record<Appointment['status'], string> = { pending: 'Pendente', confirmed: 'Confirmado', completed: 'Concluído', cancelled: 'Cancelado', no_show: 'Não compareceu' }
const colors: Record<Appointment['status'], string> = { pending: 'bg-amber-50 text-amber-700', confirmed: 'bg-emerald-50 text-emerald-700', completed: 'bg-sky-50 text-sky-700', cancelled: 'bg-slate-100 text-slate-500', no_show: 'bg-rose-50 text-rose-700' }
type EditForm = { name: string; phone: string; email: string; startsAt: string; serviceIds: string[]; status: Appointment['status']; notes: string }
const localDateTime = (value: string) => { const d = new Date(value); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}T${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}` }

export function AppointmentsPage() {
  const { establishment, loading } = useEstablishment()
  const [day, setDay] = useState(() => new Date())
  const [items, setItems] = useState<Appointment[]>([])
  const [services, setServices] = useState<Service[]>([])
  const [editing, setEditing] = useState<Appointment | null>(null)
  const [editForm, setEditForm] = useState<EditForm | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [saving, setSaving] = useState(false)

  async function load(forDay = day) {
    if (!supabase || !establishment) return
    const start = new Date(forDay.getFullYear(), forDay.getMonth(), forDay.getDate())
    const end = new Date(forDay.getFullYear(), forDay.getMonth(), forDay.getDate() + 1)
    const { data, error } = await supabase.from('appointments').select('*,service:services(name),appointment_services(service_id,sort_order,service:services(name))').eq('establishment_id', establishment.id).gte('start_at', start.toISOString()).lt('start_at', end.toISOString()).order('start_at')
    if (error) setError(error.message); else setItems((data ?? []) as Appointment[])
  }
  useEffect(() => { void load() }, [establishment, day])

  async function changeStatus(item: Appointment, status: Appointment['status']) {
    if (!supabase) return
    setBusy(item.id); setError('')
    const { error } = await supabase.from('appointments').update({ status }).eq('id', item.id)
    setBusy('')
    if (error) setError(error.message); else await load()
  }

  async function openEdit(item: Appointment) {
    if (!supabase || !establishment) return
    setEditing(item); setError('')
    setEditForm({ name: item.customer_name, phone: item.customer_phone, email: item.customer_email ?? '', startsAt: localDateTime(item.start_at), serviceIds: item.appointment_services?.length ? item.appointment_services.map(x => x.service_id) : [item.service_id], status: item.status, notes: item.internal_notes ?? '' })
    const { data, error } = await supabase.from('services').select('*').eq('establishment_id', establishment.id).order('name')
    if (error) setError(error.message); else setServices((data ?? []) as Service[])
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!editing || !editForm || !editForm.serviceIds.length) { setError('Selecione pelo menos um serviço.'); return }
    setSaving(true); setError('')
    try {
      const start = new Date(editForm.startsAt)
      await updateAppointment({ appointmentId: editing.id, serviceIds: editForm.serviceIds, name: editForm.name, phone: editForm.phone, email: editForm.email, startsAt: start.toISOString(), status: editForm.status, internalNotes: editForm.notes })
      setEditing(null); setEditForm(null)
      const target = new Date(start.getFullYear(), start.getMonth(), start.getDate())
      setDay(target); await load(target)
    } catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível atualizar este agendamento.') }
    finally { setSaving(false) }
  }

  if (loading) return <Loading/>
  return <><PageTitle eyebrow="Organize seu dia" title="Agendamentos" description="Acompanhe e atualize os atendimentos do seu estabelecimento." action={<Button onClick={() => setError('Para criar uma reserva, use o link público do estabelecimento.')}><Plus size={15}/>Novo agendamento</Button>}/>
    {error && !editing && <div className="mb-4"><Notice>{error}</Notice></div>}
    <Card className="p-0"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5"><div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-violet-50 text-brand"><CalendarDays size={17}/></span><div><div className="text-xs font-bold text-slate-800">Agenda diária</div><div className="text-[11px] text-slate-400">{items.length} atendimentos</div></div></div><div className="flex items-center gap-2"><button onClick={() => setDay(d => new Date(d.getFullYear(),d.getMonth(),d.getDate()-1))} className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 text-slate-500"><ChevronLeft size={16}/></button><button onClick={() => setDay(new Date())} className="rounded-lg border border-slate-200 px-3 py-2 text-[11px] font-bold text-slate-600">Hoje</button><input type="date" value={`${day.getFullYear()}-${String(day.getMonth()+1).padStart(2,'0')}-${String(day.getDate()).padStart(2,'0')}`} onChange={e => { const [y,m,d] = e.target.value.split('-').map(Number); setDay(new Date(y,m-1,d)) }} className="rounded-lg border border-slate-200 px-2 py-2 text-[11px] font-semibold"/><button onClick={() => setDay(d => new Date(d.getFullYear(),d.getMonth(),d.getDate()+1))} className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 text-slate-500"><ChevronRight size={16}/></button></div></div>
      {items.length === 0 ? <div className="grid min-h-60 place-items-center p-6 text-center"><div><CalendarDays className="mx-auto text-slate-300"/><div className="mt-3 text-sm font-bold">Nenhum agendamento neste dia</div><div className="mt-1 text-xs text-slate-400">Novas reservas da página pública aparecerão aqui.</div></div></div> : <div className="divide-y divide-slate-100">{items.map(item => { const names = item.appointment_services?.map(x => x.service?.name).filter(Boolean); const serviceText = names?.length ? names.join(' + ') : item.service?.name ?? 'Serviço'; return <div key={item.id} className="grid gap-4 p-5 md:grid-cols-[110px_1fr_auto] md:items-center"><div className="flex items-center gap-2 text-xs font-extrabold text-slate-800"><Clock3 size={15} className="text-brand"/>{new Date(item.start_at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}<span className="font-normal text-slate-400">— {new Date(item.end_at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</span></div><div><div className="text-xs font-bold text-slate-800">{item.customer_name}</div><div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-400"><span>{serviceText}</span><span className="inline-flex items-center gap-1"><Phone size={11}/>{item.customer_phone}</span></div></div><div className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${colors[item.status]}`}>{labels[item.status]}</span><button disabled={busy===item.id} onClick={() => void openEdit(item)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[10px] font-bold text-slate-600 hover:border-brand hover:text-brand"><Pencil size={12}/>Editar</button>{item.status==='pending'&&<button disabled={busy===item.id} onClick={() => void changeStatus(item,'confirmed')} className="rounded-lg border border-emerald-200 px-2.5 py-1.5 text-[10px] font-bold text-emerald-700 disabled:opacity-50">Confirmar</button>}{['confirmed','pending'].includes(item.status)&&<button disabled={busy===item.id} onClick={() => void changeStatus(item,'cancelled')} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[10px] font-bold text-slate-500">Cancelar</button>}</div></div> })}</div>}
    </Card>
    {editing && editForm && <div className="fixed inset-0 z-40 grid place-items-center overflow-y-auto bg-slate-900/40 p-4" onMouseDown={e => { if (e.target === e.currentTarget && !saving) { setEditing(null); setEditForm(null) } }}><form onSubmit={saveEdit} className="my-6 w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl"><div className="flex items-start justify-between"><div><div className="display text-lg font-extrabold">Editar agendamento</div><p className="mt-1 text-xs text-slate-500">Atualize cliente, serviços, horário e status.</p></div><button type="button" onClick={() => { setEditing(null); setEditForm(null) }} className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-50"><X size={17}/></button></div>
      <div className="mt-5"><div className="mb-2 text-xs font-bold text-slate-700">Serviços</div><div className="grid gap-2 sm:grid-cols-2">{services.map(service => { const selected=editForm.serviceIds.includes(service.id); return <button key={service.id} type="button" onClick={() => setEditForm({...editForm,serviceIds:selected?editForm.serviceIds.filter(id=>id!==service.id):[...editForm.serviceIds,service.id]})} className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-left ${selected?'border-brand bg-violet-50':'border-slate-200'}`}><span><span className="block text-xs font-bold text-slate-800">{service.name}{!service.active?' · inativo':''}</span><span className="mt-1 block text-[10px] text-slate-400">{service.duration_minutes} min</span></span><span className="text-xs font-bold text-slate-700">{selected?'✓':''}</span></button> })}</div></div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2"><Field label="Nome do cliente"><input required className="field" value={editForm.name} onChange={e=>setEditForm({...editForm,name:e.target.value})}/></Field><Field label="Telefone"><input required type="tel" inputMode="numeric" maxLength={16} className="field" value={editForm.phone} onChange={e=>setEditForm({...editForm,phone:formatBrazilianPhone(e.target.value)})}/></Field><Field label="E-mail"><input type="email" className="field" value={editForm.email} onChange={e=>setEditForm({...editForm,email:e.target.value})}/></Field><Field label="Data e horário"><input required type="datetime-local" className="field" value={editForm.startsAt} onChange={e=>setEditForm({...editForm,startsAt:e.target.value})}/></Field><Field label="Status"><select className="field" value={editForm.status} onChange={e=>setEditForm({...editForm,status:e.target.value as Appointment['status']})}>{Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></Field><Field label="Observações internas"><input className="field" value={editForm.notes} onChange={e=>setEditForm({...editForm,notes:e.target.value})} placeholder="Opcional"/></Field></div>
      {error && <div className="mt-4"><Notice>{error}</Notice></div>}<div className="mt-6 flex justify-end gap-2"><button type="button" onClick={() => { setEditing(null); setEditForm(null) }} className="rounded-xl px-4 py-2.5 text-xs font-bold text-slate-500">Cancelar</button><Button type="submit" busy={saving}>Salvar alterações</Button></div></form></div>}
  </>
}

function Field({label,children}:{label:string;children:React.ReactNode}){return <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-700">{label}</span>{children}</label>}
