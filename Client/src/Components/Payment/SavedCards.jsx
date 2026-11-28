import { useEffect, useState } from 'react'
import { api } from '../../api'
import CardFields from './CardFields'
import { emptyCard, demoCardPayload } from './cardValidation'
import './payment.css'

export default function SavedCards() {
  const [cards, setCards] = useState([])
  const [adding, setAdding] = useState(false)
  const [card, setCard] = useState(emptyCard)
  const [pending, setPending] = useState(false)
  const [status, setStatus] = useState('')
  useEffect(() => { api('/cards').then(data => setCards(data.cards)).catch(error => setStatus(error.message)) }, [])
  async function save(event) {
    event.preventDefault()
    if (pending) return
    setPending(true); setStatus('')
    try {
      const result = await api('/cards', { method: 'POST', body: demoCardPayload(card) })
      setCards(previous => [result.card, ...previous]); setCard(emptyCard()); setAdding(false)
      setStatus('Tarjeta de prueba guardada en tu cuenta.')
    } catch (error) { setStatus(error.message) } finally { setPending(false) }
  }
  async function remove(id) {
    setPending(true); setStatus('')
    try { await api(`/cards/${id}`, { method:'DELETE' }); setCards(previous => previous.filter(c => c.id !== id)); setStatus('Tarjeta eliminada.') }
    catch (error) { setStatus(error.message) } finally { setPending(false) }
  }
  return <section className="profile-section saved-cards"><h2>Mis tarjetas</h2><p>Guarda una tarjeta de prueba y selecciónala al comprar. No se realizan cobros.</p>
    <div className="saved-card-list">{cards.map(c => <article key={c.id} className="saved-card"><div><span className="card-brand">{c.brand} <small>PRUEBA</small></span><strong>•••• •••• •••• {c.last4}</strong><span>{c.holder}</span><small>Vence {String(c.month).padStart(2,'0')}/{String(c.year).slice(-2)}</small></div><button type="button" className="text-button" disabled={pending} onClick={() => remove(c.id)} aria-label={`Eliminar tarjeta terminada en ${c.last4}`}>Eliminar</button></article>)}</div>
    {!adding && <button type="button" className="outline-button" disabled={pending} onClick={() => { setAdding(true); setStatus('') }}>+ Añadir tarjeta</button>}
    {adding && <form onSubmit={save}><fieldset disabled={pending} className="card-fieldset"><CardFields value={card} onChange={setCard} /><div className="card-entry-actions"><button className="button" type="submit">{pending ? 'Guardando…' : 'Guardar tarjeta de prueba'}</button><button className="text-button" type="button" onClick={() => { setAdding(false); setCard(emptyCard()); setStatus('') }}>Cancelar</button></div></fieldset></form>}
    <p role="status" className="profile-status">{status}</p>
  </section>
}
