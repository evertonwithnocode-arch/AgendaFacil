const brl = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Treats entered digits as cents and formats them as a Brazilian Real amount. */
export function formatBrlInput(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 12)
  if (!digits) return ''
  return brl.format(Number(digits) / 100)
}

export function formatBrlCents(cents: number) {
  return brl.format(cents / 100)
}

export function parseBrlInputCents(value: string) {
  const digits = value.replace(/\D/g, '')
  return digits ? Number(digits) : 0
}
