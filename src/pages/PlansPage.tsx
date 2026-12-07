import { useEffect, useState } from 'react'
import { BadgeCheck, CalendarDays, CreditCard, Sparkles } from 'lucide-react'
import { Card, Loading, PageTitle } from '../components/ui'
import { useEstablishment } from '../hooks/useEstablishment'
import { supabase } from '../lib/supabase'
import type { Subscription } from '../types/database'
import { planCatalog } from '../data/plans'
import { formatBrlCents } from '../utils/currency'

const statusLabels: Record<Subscription['status'], string> = {
  trial: 'Em teste', active: 'Ativo', expired: 'Vencido', cancelled: 'Cancelado',
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

function trialDays(subscription: Subscription | null) {
  if (!subscription) return null
  const start = new Date(subscription.created_at).getTime()
  const end = new Date(subscription.trial_ends_at).getTime()
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null
  return Math.ceil((end - start) / 86_400_000)
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3 text-xs last:border-0 last:pb-0"><span className="text-slate-500">{label}</span><span className="text-right font-bold text-slate-800">{value}</span></div>
}

export function PlansPage() {
  const { establishment, loading } = useEstablishment()
  const [sub, setSub] = useState<Subscription | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    async function load() {
      if (!supabase || !establishment) return
      const { data, error } = await supabase.from('subscriptions').select('*').eq('establishment_id', establishment.id).order('created_at', { ascending: false }).limit(1).maybeSingle()
      if (!live) return
      if (error) setError(error.message)
      setSub(data as Subscription | null)
    }
    void load()
    return () => { live = false }
  }, [establishment])

  if (loading) return <Loading />
  const mainPlan = planCatalog[0]
  const currentPlanName = sub?.plan_name || mainPlan.name
  const currentAmount = sub?.amount_cents ?? mainPlan.amountCents
  const trial = sub?.status === 'trial' && new Date(sub.trial_ends_at) > new Date()
  const status = sub ? statusLabels[sub.status] : 'Sem assinatura'
  const days = trialDays(sub)
  const nextDue = sub?.status === 'trial'
    ? sub.trial_ends_at
    : sub?.current_period_end ?? (sub?.status === 'active' ? null : sub?.trial_ends_at)

  return <>
    <PageTitle eyebrow="Cresça no seu ritmo" title="Planos" description="Consulte seu plano, período de teste e datas de cobrança." />
    <div className="grid items-start gap-5 lg:grid-cols-[1.2fr_1fr]">
      <section className="h-fit self-start overflow-hidden rounded-2xl bg-[#17172b] p-7 text-white shadow-xl">
        <div className="flex items-center justify-between"><span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-violet-200"><Sparkles size={13} />Plano atual</span><span className="rounded-full bg-emerald-400/15 px-3 py-1.5 text-[10px] font-bold text-emerald-300">{trial ? 'Teste grátis' : status}</span></div>
        <h2 className="display mt-6 text-2xl font-extrabold">{currentPlanName}</h2>
        <div className="mt-3 flex items-end gap-2"><span className="display text-4xl font-extrabold">{formatBrlCents(currentAmount)}</span><span className="pb-1 text-sm text-slate-300">/ mês</span></div>
        <p className="mt-3 text-xs leading-5 text-slate-300">Tudo o que você precisa para organizar sua agenda e atender mais clientes.</p>
        <div className="mt-6 space-y-3">{['Agendamentos online ilimitados', 'Página pública personalizada', 'Gestão de serviços e clientes', 'Painel completo do estabelecimento'].map(item => <div key={item} className="flex items-center gap-2 text-xs text-slate-200"><BadgeCheck size={15} className="text-emerald-300" />{item}</div>)}</div>
      </section>

      <div className="space-y-5">
        <Card>
          <div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-violet-50 text-brand"><CalendarDays size={17} /></span><div className="text-sm font-bold">Sua assinatura</div></div>
          {error && <p className="mt-3 text-xs text-rose-600">{error}</p>}
          <div className="mt-5 space-y-4">
            <Detail label="Plano" value={currentPlanName} />
            <Detail label="Valor mensal" value={`${formatBrlCents(currentAmount)}/mês`} />
            <Detail label="Status" value={status} />
            <Detail label="Início da assinatura" value={formatDateTime(sub?.created_at)} />
            <Detail label="Próximo vencimento" value={formatDateTime(nextDue)} />
          </div>
        </Card>

        <Card>
          <h3 className="text-sm font-bold">Período de teste</h3>
          <div className="mt-5 space-y-4">
            <Detail label="Duração" value={days === null ? '—' : `${days} ${days === 1 ? 'dia' : 'dias'}`} />
            <Detail label="Início do teste" value={formatDateTime(sub?.created_at)} />
            <Detail label="Fim do teste" value={formatDateTime(sub?.trial_ends_at)} />
          </div>
        </Card>

        <Card>
          <h3 className="text-sm font-bold">Ciclo de cobrança</h3>
          <div className="mt-5 space-y-4">
            <Detail label="Início do ciclo atual" value={formatDateTime(sub?.current_period_start)} />
            <Detail label="Fim do ciclo atual" value={formatDateTime(sub?.current_period_end)} />
          </div>
        </Card>

        <Card><h3 className="text-sm font-bold">Histórico de pagamentos</h3><div className="mt-5 grid min-h-28 place-items-center text-center"><div><CreditCard className="mx-auto text-slate-300" size={20} /><div className="mt-2 text-xs font-semibold text-slate-600">Nenhum pagamento registrado</div><div className="mt-1 text-[10px] text-slate-400">Seus pagamentos aparecerão aqui.</div></div></div></Card>
      </div>
    </div>
  </>
}
