import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { appointmentRequestedEmail } from '../_shared/email-templates.ts'

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405)
  try {
    const url = Deno.env.get('SUPABASE_URL')!, key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const db = createClient(url, key, { auth: { persistSession: false } })
    const body = await req.json()
    const { establishmentId, name, phone, email, startsAt } = body
    const serviceIds = Array.isArray(body.serviceIds) ? [...new Set(body.serviceIds)] : [body.serviceId]
    if (![establishmentId, name, phone, email, startsAt].every(x => typeof x === 'string' && x.trim()) || !serviceIds.length || serviceIds.some((id: unknown) => typeof id !== 'string')) return json({ error: 'Preencha todos os campos.' }, 400)
    const start = new Date(startsAt)
    if (Number.isNaN(start.valueOf())) return json({ error: 'Horário inválido.' }, 400)
    const [{ data: est, error: estErr }, { data: foundServices, error: svcErr }] = await Promise.all([
      db.from('establishments').select('id,name,slug,min_notice_minutes,max_days_ahead').eq('id', establishmentId).single(),
      db.from('services').select('id,name,price_cents,duration_minutes,buffer_minutes,active').eq('establishment_id', establishmentId).in('id', serviceIds),
    ])
    const services = serviceIds.map((id: string) => foundServices?.find(s => s.id === id))
    if (estErr || svcErr || !est || services.some(s => !s?.active)) return json({ error: 'Estabelecimento ou serviço indisponível.' }, 404)
    const durationMinutes = services.reduce((sum, service) => sum + service!.duration_minutes, 0)
    const bufferMinutes = services[services.length - 1]!.buffer_minutes
    const priceCents = services.reduce((sum, service) => sum + service!.price_cents, 0)
    const occupiedMinutes = durationMinutes + bufferMinutes
    const now = new Date()
    if (start.getTime() < now.getTime() + est.min_notice_minutes * 60000 || start.getTime() > now.getTime() + est.max_days_ahead * 86400000) return json({ error: 'Esse horário está fora do período disponível.' }, 409)
    const localParts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(start)
    const p = Object.fromEntries(localParts.map(x => [x.type, x.value]))
    const date = `${p.year}-${p.month}-${p.day}`, time = `${p.hour}:${p.minute}:00`
    const weekdayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }
    const weekday = weekdayMap[p.weekday]
    const [hoursResult, breaksResult, blockedResult, appointmentsResult] = await Promise.all([
      db.from('business_hours').select('*').eq('establishment_id', establishmentId).eq('weekday', weekday).maybeSingle(),
      db.from('business_breaks').select('*').eq('establishment_id', establishmentId).or(`weekday.eq.${weekday},specific_date.eq.${date}`),
      db.from('blocked_slots').select('starts_at,ends_at').eq('establishment_id', establishmentId).lt('starts_at', new Date(start.getTime() + occupiedMinutes * 60000).toISOString()).gt('ends_at', start.toISOString()),
      db.from('appointments').select('start_at,occupied_until').eq('establishment_id', establishmentId).in('status', ['pending', 'confirmed']).lt('start_at', new Date(start.getTime() + occupiedMinutes * 60000).toISOString()).gt('occupied_until', start.toISOString()),
    ])
    if (hoursResult.error || breaksResult.error || blockedResult.error || appointmentsResult.error) throw hoursResult.error ?? breaksResult.error ?? blockedResult.error ?? appointmentsResult.error
    const hours = hoursResult.data, breaks = breaksResult.data, blocked = blockedResult.data, appointments = appointmentsResult.data
    if (!hours || hours.closed || time < hours.opens_at || new Date(`2000-01-01T${time}`).getTime() + occupiedMinutes * 60000 > new Date(`2000-01-01T${hours.closes_at}`).getTime()) return json({ error: 'Horário fora do funcionamento.' }, 409)
    for (const b of breaks ?? []) { const from = new Date(`2000-01-01T${b.starts_at}`).getTime(), to = new Date(`2000-01-01T${b.ends_at}`).getTime(); const slotStart = new Date(`2000-01-01T${time}`).getTime(); if (slotStart < to && slotStart + occupiedMinutes * 60000 > from) return json({ error: 'Esse horário conflita com um intervalo.' }, 409) }
    if ((blocked?.length ?? 0) || (appointments?.length ?? 0)) return json({ error: 'Esse horário acabou de ficar indisponível. Escolha outro.' }, 409)
    const { data: customer, error: customerErr } = await db.from('customers').upsert({ establishment_id: establishmentId, full_name: name.trim(), phone: phone.trim(), email: email.trim() }, { onConflict: 'establishment_id,phone' }).select('id').single()
    if (customerErr) return json({ error: 'Não foi possível registrar os dados do cliente.' }, 400)
    const end = new Date(start.getTime() + durationMinutes * 60000), occupiedUntil = new Date(end.getTime() + bufferMinutes * 60000)
    const { data: appointment, error: insertErr } = await db.from('appointments').insert({ establishment_id: establishmentId, service_id: services[0]!.id, customer_id: customer.id, customer_name: name.trim(), customer_phone: phone.trim(), customer_email: email.trim(), start_at: start.toISOString(), end_at: end.toISOString(), occupied_until: occupiedUntil.toISOString(), price_cents: priceCents, status: 'pending' }).select('id').single()
    if (insertErr) return json({ error: insertErr.code === '23P01' ? 'Esse horário acabou de ser reservado. Escolha outro.' : 'Não foi possível criar o agendamento.' }, 409)
    const { error: relationError } = await db.from('appointment_services').insert(services.map((service, sort_order) => ({ appointment_id: appointment.id, service_id: service!.id, price_cents: service!.price_cents, duration_minutes: service!.duration_minutes, buffer_minutes: service!.buffer_minutes, sort_order })))
    if (relationError) { await db.from('appointments').delete().eq('id', appointment.id); return json({ error: 'Não foi possível salvar os serviços do agendamento.' }, 500) }
    const { data: notification, error: notificationError } = await db.from('notifications').insert({ establishment_id: establishmentId, appointment_id: appointment.id, recipient: email.trim(), template: 'appointment_requested', status: 'queued' }).select('id').single()
    let emailSent = false
    if (notificationError) console.error('Could not queue appointment email', notificationError)
    if (notification) {
      try {
        const apiKey = Deno.env.get('RESEND_API_KEY')
        const from = Deno.env.get('RESEND_FROM_EMAIL')
        if (!apiKey || !from) throw new Error('RESEND_API_KEY and RESEND_FROM_EMAIL must be configured')
        const appUrl = Deno.env.get('PUBLIC_APP_URL') || 'https://www.agendafacildigital.com.br'
        const serviceNames = services.map(service => service!.name)
        const subject = `Pedido de agendamento recebido · ${est.name.replace(/[\r\n]/g, ' ')}`
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          signal: AbortSignal.timeout(8000),
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from,
            to: [email.trim()],
            subject,
            html: appointmentRequestedEmail({ customerName: name.trim(), establishmentName: est.name, serviceNames, startsAt: start.toISOString(), totalPriceCents: priceCents, appointmentUrl: `${appUrl}/agendar/${est.slug}` }),
          }),
        })
        const responseBody = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(typeof responseBody.message === 'string' ? responseBody.message : `Resend returned ${response.status}`)
        const { error: notificationUpdateError } = await db.from('notifications').update({ status: 'sent', provider_message_id: responseBody.id ?? null, sent_at: new Date().toISOString(), error: null }).eq('id', notification.id)
        if (notificationUpdateError) console.error('Could not mark appointment email as sent', notificationUpdateError)
        emailSent = true
      } catch (emailError) {
        const reason = emailError instanceof Error ? emailError.message.slice(0, 500) : 'Falha ao enviar pelo Resend'
        console.error('Could not send appointment email', reason)
        const { error: notificationUpdateError } = await db.from('notifications').update({ status: 'failed', error: reason }).eq('id', notification.id)
        if (notificationUpdateError) console.error('Could not mark appointment email as failed', notificationUpdateError)
      }
    }
    return json({ appointmentId: appointment.id, emailSent }, 201)
  } catch (error) { console.error('create-appointment failed', error); return json({ error: 'Erro interno ao processar o agendamento.' }, 500) }
})
function json(value: unknown, status = 200) { return new Response(JSON.stringify(value), { status, headers: { ...cors, 'Content-Type': 'application/json' } }) }
