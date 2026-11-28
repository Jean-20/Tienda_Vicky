import { useEffect, useRef, useState } from 'react'
import { api } from '../../api'
import { money, photo } from '../../Data/products'
import { useStore } from '../../Context/store'

const occasions = [['fiesta', 'Fiesta'], ['especial', 'Ocasión especial'], ['elegante', 'Elegante'], ['casual', 'Casual'], ['playa', 'Playa']]
const slots = { top: 'Parte superior', bottom: 'Parte inferior', dress: 'Vestido', footwear: 'Calzado', shoes: 'Calzado', accessory: 'Accesorio', outerwear: 'Abrigo' }
const profileLabels = { size: 'talla de blusa, polo o camisa', bottomSize: 'talla de pantalón o short', shoeSize: 'talla de calzado', gender: 'colección preferida' }

function ProductSuggestion({ product }) {
  const variant = product.selectedVariant
  return <article className="chat-product">
    <a className="chat-product-image" href={`#/producto/${product.id}`} aria-label={`Ver ${product.name}`}><img src={photo(product.image, 260)} alt={product.name} loading="lazy" /></a>
    <div className="chat-product-copy">
      {product.slot && <span className="chat-product-slot">{slots[product.slot] || product.slot}</span>}
      <strong>{product.name}</strong><span>{money(product.price)}</span>
      {variant && <span className="chat-variant">Talla {variant.size} · {variant.color}</span>}
      {product.reason && <p>{product.reason}</p>}
      <a className="chat-product-link" href={`#/producto/${product.id}`}>Ver prenda</a>
    </div>
  </article>
}

export default function StyleChat({ productId }) {
  const { user, products } = useStore()
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState([{ from: 'bot', text: `¡Hola${user?.name ? `, ${user.name}` : ''}! Soy tu asistente Vicky. Puedo ayudarte con nuestras prendas, horarios y tu próximo look. ¿Para qué ocasión quieres vestirte: fiesta, ocasión especial, elegante, casual o playa?` }])
  const conversationId = useRef(null)
  const inFlight = useRef(false)
  const messageArea = useRef(null)
  const inputRef = useRef(null)
  const currentProduct = products.find(p => p.id === productId)

  useEffect(() => {
    if (open && messageArea.current) messageArea.current.scrollTop = messageArea.current.scrollHeight
  }, [messages, pending, open])
  useEffect(() => { if (open) inputRef.current?.focus() }, [open])

  async function send(text, occasion) {
    if (!text.trim() || inFlight.current) return
    inFlight.current = true
    setMessages(previous => [...previous, { from: 'user', text }])
    setInput(''); setPending(true)
    try {
      const result = await api('/chat', { method: 'POST', body: {
        message: text.trim(), occasion, productId: productId || undefined,
        conversationId: conversationId.current || undefined,
      } })
      if (result.conversationId) conversationId.current = result.conversationId
      setMessages(previous => [...previous, { ...result, from: 'bot' }])
    } catch (error) {
      setMessages(previous => [...previous, { from: 'bot', text: error.message, error: true }])
    } finally { inFlight.current = false; setPending(false) }
  }

  return <div className="style-chat">
    {open && <section id="style-chat-panel" className="chat-panel" aria-label="Asistente de estilo">
      <div className="chat-heading"><div><strong>Tu asistente Vicky ✦</strong><span>Moda y atención de la tienda</span></div><button type="button" aria-label="Cerrar chat" onClick={() => setOpen(false)}>×</button></div>
      <div ref={messageArea} className="chat-messages" role="log" aria-live="polite" aria-relevant="additions" aria-busy={pending}>
        {messages.map((message, index) => <div className={`chat-message ${message.from}${message.error ? ' chat-error' : ''}`} key={index}>
          <p className="chat-message-text">{message.text}</p>
          {!!message.products?.length && <div className="chat-products">{message.products.map(product => <ProductSuggestion key={product.id} product={product} />)}</div>}
          {!!message.missingSlots?.length && <p className="chat-missing">Sin una opción compatible disponible: {message.missingSlots.map(slot => slots[slot] || slot).join(', ')}.</p>}
          {!!message.needsProfile?.length && <p className="chat-missing">Completa {message.needsProfile.map(field => profileLabels[field] || field).join(', ')} en <a href="#/cuenta">tu perfil</a>.</p>}
          {!user && (message.needsLogin || message.intent === 'login_required') && <a className="chat-product-link" href="#/login">Iniciar sesión</a>}
          {message.engine && <small className="chat-engine">{message.engine === 'reglas' ? 'Selección del catálogo y datos de la tienda' : 'Asistencia con IA'}</small>}
        </div>)}
        {pending && <p className="chat-pending">Vicky está revisando tu consulta…</p>}
      </div>
      <div className="chat-shortcuts">
        <span>Elige la ocasión de tu look</span>
        <div className="chat-occasions">{occasions.map(([code, label]) => <button type="button" disabled={pending} key={code} onClick={() => send(`Quiero un look para ${label.toLowerCase()}`, code)}>{label}</button>)}</div>
        <div className="chat-faq-actions"><button type="button" disabled={pending} onClick={() => send('¿Cuál es el horario y dónde queda la tienda?')}>Horario y ubicación</button><button type="button" disabled={pending} onClick={() => send('¿Cuál es su Instagram?')}>Instagram</button>{currentProduct && <button type="button" disabled={pending} onClick={() => send(`Cuéntame sobre ${currentProduct.name}`)}>Sobre esta prenda</button>}</div>
      </div>
      <form className="chat-form" onSubmit={event => { event.preventDefault(); send(input) }}>
        <input ref={inputRef} aria-label="Escribe tu consulta a Vicky" placeholder="Pregunta por tu look o una prenda…" maxLength={1000} value={input} onChange={event => setInput(event.target.value)} />
        <button type="submit" disabled={pending || !input.trim()} aria-label="Enviar mensaje">{pending ? '…' : '↑'}</button>
      </form>
      <p className="chat-account-hint">{user ? <a href="#/cuenta">Editar mis tallas y preferencias</a> : <><a href="#/login">Inicia sesión</a> para recibir looks con tus tallas y preferencias.</>}</p>
    </section>}
    <button type="button" className="chat-toggle" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="style-chat-panel" aria-label={open ? 'Cerrar asistente de estilo' : 'Abrir asistente de estilo'}><span className="chat-toggle-icon" aria-hidden="true">✦</span><span><strong>Chat de estilo</strong><small>¿Te ayudo con tu look?</small></span></button>
  </div>
}
