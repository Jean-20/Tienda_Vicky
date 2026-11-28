import { useRef, useState } from 'react'
import { useStore } from '../../Context/store'
import { api } from '../../api'
import { money } from '../../Data/products'

export default function Checkout() {
  const { cart, total, user, clear } = useStore()
  const [complete, setComplete] = useState(null)
  const [error, setError] = useState('')
  const attempt = useRef(null)
  const [pending, setPending] = useState(false)
  const grandTotal = total + (total >= 199 ? 0 : 15)

  async function submit(event) {
    event.preventDefault()
    if (pending) return
    setPending(true); setError('')
    const delivery = Object.fromEntries(new FormData(event.currentTarget))
    const payload = { items: cart.map(({id,size,color,quantity}) => ({id,size,color,quantity})), delivery }
    const fingerprint = JSON.stringify(payload)
    if (!attempt.current || attempt.current.fingerprint !== fingerprint) attempt.current = { fingerprint, key: crypto.randomUUID() }
    try {
      const { order } = await api('/orders', { method: 'POST', body: { ...payload, idempotencyKey: attempt.current.key } })
      clear(); setComplete(order); window.scrollTo(0,0)
    } catch (failure) { setError(failure.message) } finally { setPending(false) }
  }

  if (complete) return <section className="empty-state"><span className="success-mark">✓</span><h1>¡Tu look está en camino de ser tuyo!</h1><p>Tu pedido {complete.id.slice(0,8).toUpperCase()} quedó registrado por {money(complete.total)}. Está pendiente de pago; todavía no se ha realizado ningún cobro.</p><a className="button" href="#/productos">Seguir descubriendo →</a></section>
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
        <div className="payment-card"><strong>Transferencia con confirmación de la tienda</strong><p>Al confirmar se registra tu pedido pendiente de pago. Coordina la transferencia con la tienda; no ingreses datos de tarjeta aquí.</p></div>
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
