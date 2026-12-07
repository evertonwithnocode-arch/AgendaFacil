export const publicAppUrl = 'https://www.agendafacildigital.com.br'

export function getPublicBookingUrl(slug: string) {
  return `${publicAppUrl}/agendar/${slug}`
}
