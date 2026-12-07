export type AppointmentEmail = {
  customerName: string
  establishmentName: string
  serviceNames: string[]
  startsAt: string
  totalPriceCents: number
  appointmentUrl: string
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)

export function appointmentRequestedEmail(data: AppointmentEmail) {
  const customer = escapeHtml(data.customerName)
  const establishment = escapeHtml(data.establishmentName)
  const services = data.serviceNames.map(escapeHtml).join(' + ')
  const when = escapeHtml(new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'full', timeStyle: 'short' }).format(new Date(data.startsAt)))
  const price = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(data.totalPriceCents / 100)
  const link = escapeHtml(data.appointmentUrl)

  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pedido de agendamento recebido</title></head><body style="margin:0;background:#f5f6fb;font-family:Arial,Helvetica,sans-serif;color:#17172b"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:36px 12px;background:#f5f6fb"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fff;border-radius:20px;overflow:hidden"><tr><td style="padding:28px 32px;background:#17172b;color:#fff;font-size:20px;font-weight:700">Agenda Fácil</td></tr><tr><td style="padding:34px 32px 10px"><p style="margin:0 0 12px;color:#6d5dfc;font-size:11px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase">Pedido recebido</p><h1 style="margin:0;font-size:26px;line-height:1.25">Olá, ${customer}!</h1><p style="margin:16px 0 0;color:#647089;font-size:15px;line-height:1.7">Recebemos seu pedido de agendamento em <strong style="color:#17172b">${establishment}</strong>. O horário ainda depende da confirmação do estabelecimento.</p></td></tr><tr><td style="padding:20px 32px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f7f7fc;border-radius:14px"><tr><td style="padding:18px 20px;color:#647089;font-size:13px;line-height:1.8"><strong style="color:#17172b">Serviço(s):</strong> ${services}<br><strong style="color:#17172b">Data e horário:</strong> ${when}<br><strong style="color:#17172b">Valor:</strong> ${price}</td></tr></table></td></tr><tr><td style="padding:8px 32px 28px;color:#8791a5;font-size:12px;line-height:1.7">Você receberá uma atualização do estabelecimento quando o pedido for confirmado. Se precisar, entre em contato diretamente com o local.</td></tr></table><p style="margin:18px 0 0;color:#9aa3b4;font-size:11px">Agendamento online por Agenda Fácil</p></td></tr></table></body></html>`
}
