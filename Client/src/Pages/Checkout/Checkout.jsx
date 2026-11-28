import { useState } from 'react'
import { useStore } from '../../Context/store'
import { money } from '../../Data/products'

export default function Checkout() {
  const { cart, total, user, clear } = useStore()
  const [complete, setComplete] = useState(false)
  const [pending, setPending] = useState(false)
  const grandTotal = total + (total >= 199 ? 0 : 15)

  async function submit(event) {
    event.preventDefault()
    if (pending) return
    setPending(true)
    clear()
    setComplete(true)
    window.scrollTo(0, 0)
    setPending(false)
  }

  if (complete) return <section className="empty-state"><span className="success-mark">✓</span><h1>¡Tu look está en camino de ser tuyo!</h1><p>Completaste el pedido de demostración. No se realizó ningún cobro ni se enviaron datos.</p><a className="button" href="#/productos">Seguir descubriendo →</a></section>
  if (!cart.length) return <section className="empty-state"><h1>Primero, encuentra tus favoritos.</h1><a className="button" href="#/productos">Explorar colección</a></section>
  return <section className="section checkout">
    <div className="breadcrumb"><a href="#/carrito">Mi bolsa</a> / Finalizar pedido</div>
    <h1>Un paso más cerca.</h1>
    <p className="demo-note">Checkout de demostración. No se procesan pagos ni pedidos reales.</p>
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
        <div className="payment-card"><div className="payment-card-heading"><strong>Tarjeta de crédito o débito</strong><span>VISA · Mastercard</span></div><p>Vista de demostración: utiliza únicamente el número de prueba indicado. No se realiza ningún cobro.</p><label>Nombre en la tarjeta<input required name="cardholder" autoComplete="off" placeholder="Como aparece en la tarjeta" /></label><label>Número de tarjeta de prueba<input required name="cardNumber" inputMode="numeric" autoComplete="off" placeholder="4242 4242 4242 4242" pattern="4242 ?4242 ?4242 ?4242" title="Usa el número de prueba 4242 4242 4242 4242" /></label><div className="form-row"><label>Vencimiento<input required name="expiry" inputMode="numeric" autoComplete="off" placeholder="MM/AA" pattern="(0[1-9]|1[0-2])/[0-9]{2}" title="Usa el formato MM/AA" /></label><label>Código de seguridad de prueba<input required name="securityCode" type="password" inputMode="numeric" autoComplete="off" placeholder="123" pattern="123" title="Usa el código de prueba 123" /></label></div><small>Los datos de prueba no se guardan ni se envían.</small></div>
        <h2>04. Confirmación</h2>
        <p>Revisa los datos antes de completar esta compra de prueba.</p>
        <label className="consent"><input type="checkbox" required /> Acepto los <a href="#/terminos">términos y condiciones</a>.</label>
      </fieldset>
      <aside className="order-summary">
        <h2>Tu pedido</h2><div><span>Subtotal</span><span>{money(total)}</span></div>
        <div><span>Envío</span><span>{total >= 199 ? 'Gratis' : money(15)}</span></div>
        <div className="summary-total"><span>Total</span><span>{money(grandTotal)}</span></div>
        <button className="button" disabled={pending}>{pending ? 'Un momento…' : 'Confirmar pedido de prueba →'}</button>
        <a className="text-link" href="#/carrito">Volver a mi bolsa</a>
      </aside>
    </form>
  </section>
}
