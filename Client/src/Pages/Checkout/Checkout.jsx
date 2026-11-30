import { useEffect, useRef, useState } from 'react'
import { useStore } from '../../Context/store'
import { api } from '../../api'
import { money } from '../../Data/products'
import CardFields from '../../Components/Payment/CardFields'
import { emptyCard, demoCardPayload } from '../../Components/Payment/cardValidation'
import '../../Components/Payment/payment.css'

export default function Checkout() {
  const { cart, total, user, clear } = useStore()
  const [complete, setComplete] = useState(null)
  const [error, setError] = useState('')
  const attempt = useRef(null)
  const [pending, setPending] = useState(false)
  const [method, setMethod] = useState('tarjeta_prueba')
  const [card, setCard] = useState(emptyCard)
  const [cards, setCards] = useState([])
  const [savedCardId, setSavedCardId] = useState('')
  const [savedCvv, setSavedCvv] = useState('')
  useEffect(() => { if (user) api('/cards').then(data => setCards(data.cards)).catch(error => setError(error.message)) }, [user])
  const grandTotal = total + (total >= 199 ? 0 : 15)

  async function submit(event) {
    event.preventDefault()
    if (pending) return
    setError('')
    const delivery = Object.fromEntries(new FormData(event.currentTarget))
    try {
      let payment = { paymentMethod: method }
      if (method === 'tarjeta_prueba') {
        if (savedCardId) {
          if (!/^[0-9]{3}$/.test(savedCvv)) throw new Error('Ingresa un CVV de 3 dígitos.')
          payment.savedCardId = savedCardId
        } else payment.demoCard = demoCardPayload(card)
      }
      const payload = { items: cart.map(({id,size,color,quantity}) => ({id,size,color,quantity})), delivery, ...payment }
      const fingerprint = JSON.stringify(payload)
      if (!attempt.current || attempt.current.fingerprint !== fingerprint) attempt.current = { fingerprint, key: crypto.randomUUID() }
      setPending(true)
      const { order } = await api('/orders', { method: 'POST', body: { ...payload, idempotencyKey: attempt.current.key } })
      clear(); setCard(emptyCard()); setSavedCvv(''); setComplete({ ...order, demo: method === 'tarjeta_prueba' }); window.scrollTo(0,0)
    } catch (failure) { setError(failure.message) } finally { setPending(false) }
  }

  if (complete) return <section className="empty-state"><span className="success-mark" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none"><path d="m13 24 7.5 7.5L35 17" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg></span><h1>¡Tu look está en camino de ser tuyo!</h1><p>Tu pedido {complete.id.slice(0,8).toUpperCase()} quedó registrado por {money(complete.total)}. {complete.demo ? 'Usaste una tarjeta de prueba. Compra simulada confirmada y registrada en administración. No se realizó ningún cobro.' : 'Está pendiente de pago; todavía no se ha realizado ningún cobro.'}</p><a className="button" href="#/productos">Seguir descubriendo →</a></section>
  if (!user) return <section className="empty-state"><h1>Inicia sesión para guardar tu pedido.</h1><a className="button" href="#/login">Iniciar sesión</a></section>
  if (!cart.length) return <section className="empty-state"><h1>Primero, encuentra tus favoritos.</h1><a className="button" href="#/productos">Explorar colección</a></section>
  return <section className="section checkout">
    <div className="breadcrumb"><a href="#/carrito">Mi bolsa</a> / Finalizar pedido</div>
    <h1>Un paso más cerca.</h1>
    <p className="demo-note">El pedido se guardará en tu cuenta. El pago se confirmará por separado.</p>
    <form className="checkout-layout" onSubmit={submit}>
      <fieldset className="form-fields" disabled={pending}>
        <h2>01. Tus datos</h2>
        <div className="form-row">
          <label>Nombre completo<input required name="name" minLength={2} maxLength={150} autoComplete="name" defaultValue={user?.name} /></label>
          <label>Correo electrónico<input required name="email" type="email" autoComplete="email" defaultValue={user?.email} /></label>
        </div>
        <label>Celular<input required name="phone" type="tel" inputMode="numeric" autoComplete="tel" pattern="[0-9]{9}" placeholder="999999999" /></label>
        <h2>02. ¿Dónde lo recibes?</h2>
        <label>Dirección<input required name="address" minLength={5} maxLength={250} autoComplete="street-address" placeholder="Av., calle, número y departamento" /></label>
        <div className="form-row">
          <label>Ciudad<input required name="city" minLength={2} maxLength={100} autoComplete="address-level2" /></label>
          <label>Departamento<select name="department" required defaultValue=""><option value="" disabled>Selecciona</option>{['Amazonas', 'Áncash', 'Apurímac', 'Arequipa', 'Ayacucho', 'Cajamarca', 'Callao', 'Cusco', 'Huancavelica', 'Huánuco', 'Ica', 'Junín', 'La Libertad', 'Lambayeque', 'Lima', 'Loreto', 'Madre de Dios', 'Moquegua', 'Pasco', 'Piura', 'Puno', 'San Martín', 'Tacna', 'Tumbes', 'Ucayali'].map(d => <option key={d}>{d}</option>)}</select></label>
        </div>
        <label>Referencia (opcional)<input name="reference" maxLength={250} /></label>
        <h2>03. Método de pago</h2>
        <div className="payment-options"><label><input type="radio" checked={method === 'tarjeta_prueba'} onChange={() => setMethod('tarjeta_prueba')} /> Tarjeta (prueba)</label><label><input type="radio" checked={method === 'transferencia'} onChange={() => { setMethod('transferencia'); setCard(emptyCard()); setSavedCvv('') }} /> Transferencia</label></div>
        {method === 'tarjeta_prueba' ? <>
          {!!cards.length && <label className="checkout-card-select">Tarjeta<select value={savedCardId} onChange={e => { setSavedCardId(e.target.value); setCard(emptyCard()); setSavedCvv('') }}><option value="">Ingresar una tarjeta nueva</option>{cards.map(c => <option key={c.id} value={c.id}>{c.brand} •••• {c.last4} · {c.holder} · {String(c.month).padStart(2,'0')}/{c.year} (prueba)</option>)}</select></label>}
          {savedCardId ? <div className="card-entry"><p className="card-test-note">Tarjeta de prueba guardada. No se realizará un cobro.</p><label>CVV de prueba<input type="password" inputMode="numeric" autoComplete="off" maxLength={3} pattern="[0-9]{3}" required value={savedCvv} onChange={e => setSavedCvv(e.target.value.replace(/\D/g,''))} placeholder="123" /></label><small>El CVV no se guarda ni se envía.</small></div> : <CardFields value={card} onChange={setCard} />}
          <p>Puedes guardar una tarjeta desde <a className="text-link" href="#/cuenta">Mi cuenta → Datos de cuenta</a>.</p>
        </> : <div className="payment-card"><strong>Transferencia con confirmación de la tienda</strong><p>Coordina la transferencia con la tienda. Tu pedido quedará pendiente de pago.</p></div>}
        <h2>04. Confirmación</h2>
        <p>Revisa los datos antes de completar tu pedido.</p>
        <label className="consent"><input type="checkbox" required /> Acepto los <a href="#/terminos">términos y condiciones</a>.</label>
      </fieldset>
      <aside className="order-summary">
        <h2>Tu pedido</h2><div><span>Subtotal</span><span>{money(total)}</span></div>
        <div><span>Envío</span><span>{total >= 199 ? 'Gratis' : money(15)}</span></div>
        <div className="summary-total"><span>Total</span><span>{money(grandTotal)}</span></div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button" disabled={pending}>{pending ? 'Un momento…' : 'Registrar pedido →'}</button>
        <a className="text-link" href="#/carrito">Volver a mi bolsa</a>
      </aside>
    </form>
  </section>
}
