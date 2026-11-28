export const emptyCard = () => ({ holder: '', number: '', expiry: '', cvv: '' })

export function demoCardPayload(card) {
  if (card.holder.trim().length < 2) throw new Error('Ingresa el nombre del titular.')
  if (card.number.replace(/\s/g, '') !== '4242424242424242') throw new Error('Usa la tarjeta de prueba 4242 4242 4242 4242. Los pagos reales aún no están habilitados.')
  if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(card.expiry)) throw new Error('Ingresa el vencimiento en formato MM/AA.')
  const [month, shortYear] = card.expiry.split('/').map(Number)
  const year = 2000 + shortYear
  const now = new Date()
  if (year < now.getFullYear() || (year === now.getFullYear() && month < now.getMonth() + 1)) throw new Error('La tarjeta está vencida.')
  if (card.cvv !== '123') throw new Error('Usa el CVV de prueba 123.')
  // Only non-sensitive demonstration metadata crosses the API boundary.
  return { token: 'demo_visa_4242', holder: card.holder.trim(), month, year }
}

