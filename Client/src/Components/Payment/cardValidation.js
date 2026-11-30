export const emptyCard = () => ({ holder: '', number: '', expiry: '', cvv: '' })

export function demoCardPayload(card) {
  if (card.holder.trim().length < 2) throw new Error('Ingresa el nombre del titular.')
  if (!/^[0-9]{16}$/.test(card.number.replace(/\s/g, ''))) throw new Error('Ingresa exactamente 16 dígitos para la tarjeta simulada.')
  if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(card.expiry)) throw new Error('Ingresa el vencimiento en formato MM/AA.')
  const [month, shortYear] = card.expiry.split('/').map(Number)
  const year = 2000 + shortYear
  const now = new Date()
  if (year < now.getFullYear() || (year === now.getFullYear() && month < now.getMonth() + 1)) throw new Error('La tarjeta está vencida.')
  if (!/^[0-9]{3}$/.test(card.cvv)) throw new Error('Ingresa un CVV de 3 dígitos.')
  // Only non-sensitive demonstration metadata crosses the API boundary.
  return { token: 'demo_visa_4242', holder: card.holder.trim(), month, year, last4: card.number.replace(/\s/g, '').slice(-4) }
}

