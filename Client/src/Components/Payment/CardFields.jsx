export default function CardFields({ value, onChange }) {
  const update = (key, next) => onChange({ ...value, [key]: next })
  return <div className="card-entry">
    <div className="card-entry-heading"><strong>Tarjeta de crédito o débito</strong><span>VISA · PRUEBA</span></div>
    <p className="card-test-note">Modo de prueba, sin cobros. Usa cualquier número de <strong>16 dígitos</strong>, una fecha futura y un CVV de <strong>3 dígitos</strong>. No ingreses una tarjeta real.</p>
    <label>Nombre del titular<input required autoComplete="off" value={value.holder} maxLength={100} minLength={2} onChange={e => update('holder', e.target.value)} placeholder="Como aparece en la tarjeta" /></label>
    <label>Número de tarjeta<input required autoComplete="off" inputMode="numeric" value={value.number} maxLength={19} pattern="[0-9]{4} [0-9]{4} [0-9]{4} [0-9]{4}" title="Cualquier combinación de 16 dígitos" onChange={e => update('number', e.target.value.replace(/\D/g, '').slice(0, 16).replace(/(.{4})/g, '$1 ').trim())} placeholder="4242 4242 4242 4242" /></label>
    <div className="form-row"><label>Vencimiento (MM/AA)<input required autoComplete="off" inputMode="numeric" maxLength={5} pattern="(0[1-9]|1[0-2])/[0-9]{2}" value={value.expiry} onChange={e => { const digits = e.target.value.replace(/\D/g, '').slice(0, 4); update('expiry', digits.length > 2 ? `${digits.slice(0,2)}/${digits.slice(2)}` : digits) }} placeholder="MM/AA" /></label><label>CVV<input required type="password" autoComplete="off" inputMode="numeric" maxLength={3} pattern="[0-9]{3}" title="CVV de 3 dígitos" value={value.cvv} onChange={e => update('cvv', e.target.value.replace(/\D/g, '').slice(0,3))} placeholder="123" /></label></div>
    <small>El número completo y el CVV no se envían al servidor ni se guardan.</small>
  </div>
}
