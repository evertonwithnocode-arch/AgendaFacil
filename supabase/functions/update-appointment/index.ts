import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const validStatuses = ['pending', 'confirmed', 'completed', 'cancelled', 'no_show']

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405)
  try {
    const url = Deno.env.get('SUPABASE_URL')!, anonKey = Deno.env.get('SUPABASE_ANON_KEY')!, serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return json({ error: 'Faça login para editar agendamentos.' }, 401)
    const authClient = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } })
    const { data: authData, error: authError } = await authClient.auth.getUser()
    if (authError || !authData.user) return json({ error: 'Sua sessão expirou. Entre novamente.' }, 401)
    const db = createClient(url, serviceKey, { auth: { persistSession: false } })
    const body = await req.json()
    const { appointmentId, name, phone, email, startsAt, status, internalNotes = '' } = body
    const serviceIds = Array.isArray(body.serviceIds) ? [...new Set(body.serviceIds)] : [body.serviceId]
    if (![appointmentId, name, phone, startsAt].every(x => typeof x === 'string' && x.trim()) || (email != null && typeof email !== 'string') || !serviceIds.length || serviceIds.some((id: unknown) => typeof id !== 'string') || !validStatuses.includes(status) || typeof internalNotes !== 'string') return json({ error: 'Confira os campos do agendamento.' }, 400)
    const customerEmail = typeof email === 'string' ? email.trim() : ''
    const start = new Date(startsAt)
    if (Number.isNaN(start.valueOf())) return json({ error: 'Data e horário inválidos.' }, 400)

    const { data: appointment, error: appointmentError } = await db.from('appointments').select('id,establishment_id,service_id,status,start_at').eq('id', appointmentId).single()
    if (appointmentError || !appointment) return json({ error: 'Agendamento não encontrado.' }, 404)
    const [{ data: establishment }, { data: profile }, { data: oldRelations }] = await Promise.all([
      db.from('establishments').select('id,owner_id,min_notice_minutes,max_days_ahead').eq('id', appointment.establishment_id).single(),
      db.from('profiles').select('role,account_status').eq('id', authData.user.id).single(),
      db.from('appointment_services').select('service_id').eq('appointment_id', appointment.id).order('sort_order'),
    ])
    if (!establishment || !profile || profile.account_status !== 'active' || (establishment.owner_id !== authData.user.id && profile.role !== 'admin')) return json({ error: 'Você não tem permissão para editar este agendamento.' }, 403)
    const oldServiceIds = oldRelations?.length ? oldRelations.map(x => x.service_id) : [appointment.service_id]
    const [{ data: foundServices, error: serviceError }] = await Promise.all([
      db.from('services').select('id,price_cents,duration_minutes,buffer_minutes,active').eq('establishment_id', establishment.id).in('id', serviceIds),
    ])
    const services = serviceIds.map((id: string) => foundServices?.find(s => s.id === id))
    if (serviceError || services.some(s => !s || (!s.active && !oldServiceIds.includes(s.id)))) return json({ error: 'Um dos serviços selecionados está indisponível.' }, 400)
    const durationMinutes = services.reduce((sum, service) => sum + service!.duration_minutes, 0)
    const bufferMinutes = services[services.length - 1]!.buffer_minutes
    const occupiedMinutes = durationMinutes + bufferMinutes
    const priceCents = services.reduce((sum, service) => sum + service!.price_cents, 0)
    const servicesChanged = oldServiceIds.length !== serviceIds.length || oldServiceIds.some((id: string, i: number) => id !== serviceIds[i])
    const scheduleChanged = new Date(appointment.start_at).getTime() !== start.getTime() || servicesChanged || (['cancelled', 'no_show'].includes(appointment.status) && ['pending', 'confirmed'].includes(status))

    if (scheduleChanged && ['pending', 'confirmed'].includes(status)) {
      const now = Date.now()
      if (start.getTime() < now + establishment.min_notice_minutes * 60000 || start.getTime() > now + establishment.max_days_ahead * 86400000) return json({ error: 'Esse horário está fora do período permitido pela antecedência e janela de agendamento.' }, 409)
      const localParts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(start)
      const p = Object.fromEntries(localParts.map(x => [x.type, x.value]))
      const date = `${p.year}-${p.month}-${p.day}`, time = `${p.hour}:${p.minute}:00`
      const weekday = ({ Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 } as Record<string, number>)[p.weekday]
      const occupiedUntil = new Date(start.getTime() + occupiedMinutes * 60000)
      const [hoursResult, breaksResult, blockedResult, conflictsResult] = await Promise.all([
        db.from('business_hours').select('*').eq('establishment_id', establishment.id).eq('weekday', weekday).maybeSingle(),
        db.from('business_breaks').select('*').eq('establishment_id', establishment.id).or(`weekday.eq.${weekday},specific_date.eq.${date}`),
        db.from('blocked_slots').select('id').eq('establishment_id', establishment.id).lt('starts_at', occupiedUntil.toISOString()).gt('ends_at', start.toISOString()),
        db.from('appointments').select('id').eq('establishment_id', establishment.id).neq('id', appointment.id).in('status', ['pending', 'confirmed']).lt('start_at', occupiedUntil.toISOString()).gt('occupied_until', start.toISOString()),
      ])
      if (hoursResult.error || breaksResult.error || blockedResult.error || conflictsResult.error) throw hoursResult.error ?? breaksResult.error ?? blockedResult.error ?? conflictsResult.error
      const hours = hoursResult.data
      if (!hours || hours.closed || !hours.opens_at || !hours.closes_at || time < hours.opens_at || new Date(`2000-01-01T${time}`).getTime() + occupiedMinutes * 60000 > new Date(`2000-01-01T${hours.closes_at}`).getTime()) return json({ error: 'O horário escolhido está fora do funcionamento.' }, 409)
      const slotStart = new Date(`2000-01-01T${time}`).getTime()
      for (const b of breaksResult.data ?? []) {
        const from = new Date(`2000-01-01T${b.starts_at}`).getTime(), to = new Date(`2000-01-01T${b.ends_at}`).getTime()
        if (slotStart < to && slotStart + occupiedMinutes * 60000 > from) return json({ error: 'O horário escolhido conflita com um intervalo.' }, 409)
      }
      if ((blockedResult.data?.length ?? 0) || (conflictsResult.data?.length ?? 0)) return json({ error: 'Esse horário acabou de ficar ocupado. Escolha outro.' }, 409)
    }

    const { data: customer, error: customerError } = await db.from('customers').upsert({ establishment_id: establishment.id, full_name: name.trim(), phone: phone.trim(), email: customerEmail || null }, { onConflict: 'establishment_id,phone' }).select('id').single()
    if (customerError) return json({ error: 'Não foi possível salvar os dados do cliente.' }, 400)
    const { error: updateError } = await db.rpc('save_appointment_bundle', {
      p_appointment_id: appointment.id,
      p_service_ids: serviceIds,
      p_customer_id: customer.id,
      p_customer_name: name.trim(),
      p_customer_phone: phone.trim(),
      p_customer_email: customerEmail || null,
      p_start_at: start.toISOString(),
      p_status: status,
      p_internal_notes: internalNotes.trim(),
    })
    if (updateError) return json({ error: updateError.code === '23P01' ? 'Esse horário conflita com outro agendamento.' : updateError.message }, 409)
    if (new Date(appointment.start_at).getTime() !== start.getTime() && customerEmail) await db.from('notifications').insert({ establishment_id: establishment.id, appointment_id: appointment.id, recipient: customerEmail, template: 'appointment_rescheduled', status: 'queued' })
    return json({ appointmentId: appointment.id })
  } catch (error) { console.error('update-appointment failed', error); return json({ error: 'Erro interno ao atualizar o agendamento.' }, 500) }
})

function json(value: unknown, status = 200) { return new Response(JSON.stringify(value), { status, headers: { ...cors, 'Content-Type': 'application/json' } }) }
