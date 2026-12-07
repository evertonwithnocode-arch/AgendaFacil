import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const validStatuses = ['trial', 'active', 'expired', 'cancelled']
const planCatalog = {
  'agendaai-start-monthly': { name: 'Start', amountCents: 6000 },
} as const

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405)
  try {
    const url = Deno.env.get('SUPABASE_URL')!, anonKey = Deno.env.get('SUPABASE_ANON_KEY')!, serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return json({ error: 'Faça login como Super Admin.' }, 401)
    const auth = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } })
    const { data: authData, error: authError } = await auth.auth.getUser()
    if (authError || !authData.user) return json({ error: 'Sua sessão expirou. Entre novamente.' }, 401)
    const db = createClient(url, serviceKey, { auth: { persistSession: false } })
    const { data: profile, error: profileError } = await db.from('profiles').select('role,account_status').eq('id', authData.user.id).single()
    if (profileError || profile?.role !== 'admin' || profile.account_status !== 'active') return json({ error: 'Somente um Super Admin ativo pode alterar planos.' }, 403)

    const body = await req.json()
    const { subscriptionId, establishmentId, planId, status, trialEndsAt, currentPeriodStart, currentPeriodEnd } = body
    if (typeof establishmentId !== 'string' || typeof planId !== 'string' || !Object.prototype.hasOwnProperty.call(planCatalog, planId) || !validStatuses.includes(status) || typeof trialEndsAt !== 'string' || Number.isNaN(Date.parse(trialEndsAt))) return json({ error: 'Confira o plano, status e fim do teste.' }, 400)
    if ((currentPeriodStart && Number.isNaN(Date.parse(currentPeriodStart))) || (currentPeriodEnd && Number.isNaN(Date.parse(currentPeriodEnd)))) return json({ error: 'As datas do ciclo são inválidas.' }, 400)
    if (currentPeriodStart && currentPeriodEnd && new Date(currentPeriodEnd) <= new Date(currentPeriodStart)) return json({ error: 'O vencimento precisa ser posterior ao início do ciclo.' }, 400)

    const { data: establishment, error: establishmentError } = await db.from('establishments').select('id').eq('id', establishmentId).single()
    if (establishmentError || !establishment) return json({ error: 'Estabelecimento não encontrado.' }, 404)
    const selectedPlan = planCatalog[planId as keyof typeof planCatalog]
    const values = { plan_name: selectedPlan.name, amount_cents: selectedPlan.amountCents, status, trial_ends_at: new Date(trialEndsAt).toISOString(), current_period_start: currentPeriodStart ? new Date(currentPeriodStart).toISOString() : null, current_period_end: currentPeriodEnd ? new Date(currentPeriodEnd).toISOString() : null }
    let oldPlan: Record<string, unknown> | null = null
    let subscription
    if (subscriptionId) {
      const { data: current, error: currentError } = await db.from('subscriptions').select('*').eq('id', subscriptionId).eq('establishment_id', establishmentId).single()
      if (currentError || !current) return json({ error: 'Assinatura não encontrada para esse estabelecimento.' }, 404)
      oldPlan = { plan_name: current.plan_name, amount_cents: current.amount_cents, status: current.status, trial_ends_at: current.trial_ends_at, current_period_start: current.current_period_start, current_period_end: current.current_period_end }
      const { data, error } = await db.from('subscriptions').update(values).eq('id', subscriptionId).select().single()
      if (error) throw error
      subscription = data
    } else {
      const { data, error } = await db.from('subscriptions').insert({ establishment_id: establishmentId, ...values }).select().single()
      if (error) throw error
      subscription = data
    }
    const { error: auditError } = await db.from('audit_logs').insert({ actor_id: authData.user.id, establishment_id: establishmentId, action: 'subscription.admin_updated', entity_type: 'subscriptions', entity_id: subscription.id, details: { before: oldPlan, after: values } })
    if (auditError) console.error('Could not write subscription audit log', auditError)
    return json({ subscriptionId: subscription.id })
  } catch (error) { console.error('admin-update-subscription failed', error); return json({ error: 'Não foi possível atualizar o plano.' }, 500) }
})

function json(value: unknown, status = 200) { return new Response(JSON.stringify(value), { status, headers: { ...cors, 'Content-Type': 'application/json' } }) }
