/** Formats Brazilian fixed and mobile numbers as (DD) XXXX-XXXX or (DD) XXXXX-XXXX. */
export function formatBrazilianPhone(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 11)
  if (digits.length <= 2) return digits ? `(${digits}` : ''

  const ddd = digits.slice(0, 2)
  const number = digits.slice(2)
  const splitAt = digits.length > 10 ? 5 : 4
  if (number.length <= splitAt) return `(${ddd}) ${number}`
  return `(${ddd}) ${number.slice(0, splitAt)}-${number.slice(splitAt)}`
}
