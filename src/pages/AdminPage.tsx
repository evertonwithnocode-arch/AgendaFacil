import { useEffect, useState } from 'react'
import { Building2, CalendarDays, Edit3, Search, ShieldCheck, Users, Wallet, X } from 'lucide-react'
import { Button, Card, Loading, Notice, PageTitle } from '../components/ui'
import { supabase } from '../lib/supabase'
import { planCatalog, type PlanId } from '../data/plans'
import { formatBrlCents } from '../utils/currency'
import type { Establishment, Profile, Subscription } from '../types/database'

type Row = Profile & { establishment?: Pick<Establishment, 'name'|'id'>; subscription?: Subscription }
type PlanForm = { planId:PlanId; status:Subscription['status']; trialEndsAt:string; periodStart:string; periodEnd:string }
const statuses:Record<Subscription['status'],string>={trial:'Em teste',active:'Ativo',expired:'Vencido',cancelled:'Cancelado'}
const localDateTime=(value:string|null|undefined)=>{if(!value)return '';const d=new Date(value);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}T${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`}

export function AdminPage(){
 const [rows,setRows]=useState<Row[]>([])
 const [counts,setCounts]=useState({users:0,businesses:0,trials:0,active:0,expired:0,mrr:0})
 const [loading,setLoading]=useState(true)
 const [error,setError]=useState('')
 const [term,setTerm]=useState('')
 const [allowed,setAllowed]=useState(false)
 const [editing,setEditing]=useState<Row|null>(null)
 const [form,setForm]=useState<PlanForm|null>(null)
 const [saving,setSaving]=useState(false)

 async function load(){
  if(!supabase)return
  const {data:userData,error:userError}=await supabase.auth.getUser()
  if(userError||!userData.user){setError('Faça login novamente.');setLoading(false);return}
  const {data:profile}=await supabase.from('profiles').select('role').eq('id',userData.user.id).maybeSingle()
  if(profile?.role!=='admin'){setAllowed(false);setLoading(false);return}
  setAllowed(true)
  const [{data:profiles,error:pErr},{data:establishments,error:eErr},{data:subs,error:sErr}]=await Promise.all([
   supabase.from('profiles').select('*').order('created_at',{ascending:false}),
   supabase.from('establishments').select('id,owner_id,name,created_at,category,slug'),
   supabase.from('subscriptions').select('*'),
  ])
  if(pErr||eErr||sErr){setError((pErr??eErr??sErr)?.message??'Erro ao carregar dados');setLoading(false);return}
  const es=establishments??[],ss=(subs??[]) as Subscription[],list=(profiles??[]) as Profile[]
  const result=list.map(p=>({...p,establishment:es.find(e=>e.owner_id===p.id),subscription:ss.find(s=>es.some(e=>e.id===s.establishment_id&&e.owner_id===p.id))}))
  const now=Date.now()
  setRows(result)
  setCounts({users:list.length,businesses:es.length,trials:ss.filter(x=>x.status==='trial'&&new Date(x.trial_ends_at).getTime()>now).length,active:ss.filter(x=>x.status==='active').length,expired:ss.filter(x=>x.status==='expired'||(x.status==='trial'&&new Date(x.trial_ends_at).getTime()<=now)).length,mrr:ss.filter(x=>x.status==='active').reduce((a,x)=>a+x.amount_cents,0)})
  setLoading(false)
 }
 useEffect(()=>{void load()},[])

 function openEditor(row:Row){
  setEditing(row);setError('')
  const sub=row.subscription
  const matchingPlan=planCatalog.find(plan=>plan.name===sub?.plan_name&&plan.amountCents===sub?.amount_cents)??planCatalog[0]
  setForm({planId:matchingPlan.id,status:sub?.status??'trial',trialEndsAt:localDateTime(sub?.trial_ends_at??new Date(Date.now()+5*86400000).toISOString()),periodStart:localDateTime(sub?.current_period_start),periodEnd:localDateTime(sub?.current_period_end)})
 }
 async function savePlan(e:React.FormEvent){
  e.preventDefault()
  if(!supabase||!editing?.establishment||!form)return
  setSaving(true);setError('')
  const {error}=await supabase.functions.invoke('admin-update-subscription',{body:{subscriptionId:editing.subscription?.id??null,establishmentId:editing.establishment.id,planId:form.planId,status:form.status,trialEndsAt:form.trialEndsAt?new Date(form.trialEndsAt).toISOString():null,currentPeriodStart:form.periodStart?new Date(form.periodStart).toISOString():null,currentPeriodEnd:form.periodEnd?new Date(form.periodEnd).toISOString():null}})
  setSaving(false)
  if(error){setError(error.message);return}
  setEditing(null);setForm(null);await load()
 }
 async function toggle(row:Row){
  if(!supabase)return
  setError('');const next=row.account_status==='active'?'blocked':'active'
  const {error}=await supabase.from('profiles').update({account_status:next}).eq('id',row.id)
  if(error)setError(error.message);else setRows(xs=>xs.map(x=>x.id===row.id?{...x,account_status:next}:x))
 }
 if(loading)return <Loading/>
 if(!allowed)return <div className="mx-auto max-w-lg py-24 text-center"><ShieldCheck className="mx-auto text-slate-300" size={32}/><h1 className="display mt-4 text-xl font-extrabold">Acesso restrito</h1><p className="mt-2 text-sm text-slate-500">Esta área é exclusiva do Super Admin da plataforma.</p></div>
 const filtered=rows.filter(x=>`${x.full_name} ${x.id} ${x.establishment?.name??''}`.toLowerCase().includes(term.toLowerCase()))
 return <>
  <PageTitle eyebrow="Administração da plataforma" title="Super Admin" description="Visão geral das contas e estabelecimentos Agenda Fácil."/>
  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[{label:'Usuários',value:counts.users,icon:Users},{label:'Estabelecimentos',value:counts.businesses,icon:Building2},{label:'Em teste',value:counts.trials,icon:CalendarDays},{label:'Assinaturas ativas',value:counts.active,icon:ShieldCheck}].map(x=>{const I=x.icon;return <Card key={x.label}><div className="flex items-center justify-between"><span className="text-xs font-semibold text-slate-500">{x.label}</span><I size={17} className="text-brand"/></div><div className="display mt-3 text-2xl font-extrabold">{x.value}</div></Card>})}</div>
  <div className="mt-4 grid gap-4 sm:grid-cols-2"><Card><div className="flex items-center gap-2 text-xs font-semibold text-slate-500"><Wallet size={16} className="text-emerald-600"/>MRR atual</div><div className="display mt-2 text-2xl font-extrabold">{new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(counts.mrr/100)}</div></Card><Card><div className="flex items-center gap-2 text-xs font-semibold text-slate-500"><CalendarDays size={16} className="text-rose-500"/>Assinaturas vencidas</div><div className="display mt-2 text-2xl font-extrabold">{counts.expired}</div></Card></div>
  {error&&!editing&&<div className="mt-4"><Notice>{error}</Notice></div>}
  <Card className="mt-5 p-0"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5"><div><h2 className="text-sm font-bold">Contas cadastradas</h2><p className="mt-1 text-[11px] text-slate-400">Gerencie acesso e plano de cada estabelecimento</p></div><div className="relative"><Search className="absolute left-3 top-2.5 text-slate-400" size={14}/><input value={term} onChange={e=>setTerm(e.target.value)} placeholder="Buscar conta..." className="field w-60 pl-9"/></div></div>
   <div className="overflow-x-auto"><table className="w-full min-w-[950px] text-left"><thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-400"><tr>{['Proprietário','Estabelecimento','Cadastro','Status da conta','Plano','Ação'].map(x=><th key={x} className="px-5 py-3 font-bold">{x}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{filtered.map(row=>{const sub=row.subscription;const subLabel=sub?.status==='trial'&&new Date(sub.trial_ends_at)<=new Date()?'Teste vencido':sub?statuses[sub.status]:'Sem plano';return <tr key={row.id} className="text-xs"><td className="px-5 py-4"><div className="font-bold text-slate-800">{row.full_name||'Sem nome'}</div><div className="mt-1 text-[10px] text-slate-400">{row.id}</div></td><td className="px-5 py-4 font-semibold text-slate-600">{row.establishment?.name??'Ainda não configurado'}</td><td className="px-5 py-4 text-slate-500">{new Date(row.created_at).toLocaleDateString('pt-BR')}</td><td className="px-5 py-4"><span className={`rounded-full px-2 py-1 text-[10px] font-bold ${row.account_status==='active'?'bg-emerald-50 text-emerald-700':'bg-rose-50 text-rose-700'}`}>{row.account_status==='active'?'Ativa':'Bloqueada'}</span></td><td className="px-5 py-4"><div className="font-semibold text-slate-700">{sub?.plan_name??'—'}</div><div className="mt-1 text-[10px] text-slate-400">{subLabel}{sub?` · ${formatBrlCents(sub.amount_cents)}/mês`:''}</div></td><td className="px-5 py-4"><div className="flex items-center gap-3"><button disabled={!row.establishment} onClick={()=>openEditor(row)} className="inline-flex items-center gap-1 font-bold text-brand disabled:opacity-40"><Edit3 size={13}/>Editar plano</button><button onClick={()=>void toggle(row)} className="font-bold text-slate-500">{row.account_status==='active'?'Bloquear':'Desbloquear'}</button></div></td></tr>})}</tbody></table></div>
  </Card>
  {editing&&form&&<div className="fixed inset-0 z-40 grid place-items-center overflow-y-auto bg-slate-900/40 p-4" onMouseDown={e=>{if(e.target===e.currentTarget&&!saving){setEditing(null);setForm(null)}}}><form onSubmit={savePlan} className="my-6 w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl"><div className="flex items-start justify-between"><div><div className="display text-lg font-extrabold">Editar plano do usuário</div><p className="mt-1 text-xs text-slate-500">{editing.full_name} · {editing.establishment?.name}</p></div><button type="button" onClick={()=>{setEditing(null);setForm(null)}} className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-50"><X size={17}/></button></div>
   <div className="mt-5 grid gap-4 sm:grid-cols-2"><Field label="Plano da plataforma"><select required className="field" value={form.planId} onChange={e=>setForm({...form,planId:e.target.value as PlanId})}>{planCatalog.map(plan=><option key={plan.id} value={plan.id}>{plan.name} — {plan.billingLabel}</option>)}</select></Field><Field label="Status"><select className="field" value={form.status} onChange={e=>setForm({...form,status:e.target.value as Subscription['status']})}>{Object.entries(statuses).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></Field><Field label="Fim do teste"><input required type="datetime-local" className="field" value={form.trialEndsAt} onChange={e=>setForm({...form,trialEndsAt:e.target.value})}/></Field><Field label="Início do ciclo"><input type="datetime-local" className="field" value={form.periodStart} onChange={e=>setForm({...form,periodStart:e.target.value})}/></Field><Field label="Vencimento do plano"><input type="datetime-local" className="field" value={form.periodEnd} onChange={e=>setForm({...form,periodEnd:e.target.value})}/></Field></div>
   <p className="mt-3 rounded-xl bg-amber-50 p-3 text-[11px] leading-5 text-amber-800">Esta edição administrativa altera o acesso e os dados do plano. Ela não cobra o usuário nem confirma pagamentos.</p>{error&&<div className="mt-4"><Notice>{error}</Notice></div>}<div className="mt-6 flex justify-end gap-2"><button type="button" onClick={()=>{setEditing(null);setForm(null)}} className="rounded-xl px-4 py-2.5 text-xs font-bold text-slate-500">Cancelar</button><Button type="submit" busy={saving}>Salvar plano</Button></div>
  </form></div>}
 </>
}

function Field({label,children}:{label:string;children:React.ReactNode}){return <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-700">{label}</span>{children}</label>}
