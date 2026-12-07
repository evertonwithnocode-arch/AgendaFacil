export const planCatalog = [
  { id: 'agendaai-start-monthly', name: 'Start', amountCents: 6000, billingLabel: 'R$ 60,00/mês' },
] as const

export type PlanId = typeof planCatalog[number]['id']

export function getPlanById(id: string) {
  return planCatalog.find(plan => plan.id === id)
}
