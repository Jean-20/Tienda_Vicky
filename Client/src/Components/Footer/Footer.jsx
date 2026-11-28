import { useState } from 'react'
import Icon from '../UI/Icon'
export default function Footer() {
  const [subscribed, setSubscribed] = useState(false)
  function subscribe(event) {
    event.preventDefault()
    setSubscribed(true)
  }
  return <><section className="newsletter"><div><span className="eyebrow">EL CLUB VICKY</span><h2>Las cosas bonitas se comparten.</h2><p>Inspiración, novedades y un poquito más de Vicky en tu correo.</p></div><form onSubmit={subscribe}><label className="email-field"><input name="email" type="email" placeholder="Tu correo electrónico" aria-label="Correo para novedades" required /><button aria-label="Suscribirme"><Icon name="arrow" /></button></label><label className="consent"><input type="checkbox" required /> Acepto la <a href="#/privacidad">política de privacidad</a>.</label>{subscribed && <p role="status">¡Gracias! Formulario de demostración listo.</p>}</form></section><footer className="footer"><div className="footer-top"><div><a className="brand footer-brand" href="#/">vicky</a><p>Prendas que te acompañan.<br />Un estilo que es solo tuyo.</p><span className="eyebrow">DE PERÚ, CON AMOR.</span></div><div><h3>Explora</h3><a href="#/productos?nuevos=1">Novedades</a><a href="#/productos">Toda la colección</a><a href="#/productos?ofertas=1">Sale</a></div><div><h3>Estamos para ti</h3><a href="#/envios">Envíos y entregas</a><a href="#/cambios">Cambios y devoluciones</a><a href="#/tallas">Guía de tallas</a><a href="#/contacto">Contáctanos</a></div><div><h3>Universo Vicky</h3><a href="#/nosotros">Nuestra esencia</a><a href="#/login">Mi cuenta</a><a href="#/favoritos">Mis favoritos</a></div></div><div className="footer-bottom"><span>© {new Date().getFullYear()} Vicky. Todos los derechos reservados.</span><div><a href="#/privacidad">Privacidad</a><a href="#/terminos">Términos y condiciones</a><span>PERÚ · PEN S/</span></div></div></footer></>
}
