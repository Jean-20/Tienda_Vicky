import { useState } from 'react'

export default function StyleChat() {
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState([{ from: 'bot', text: '¡Hola! Soy tu asistente de estilo Vicky. ¿Buscas inspiración para un look casual, elegante o para una ocasión especial?' }])
  function send(event) {
    event.preventDefault()
    const text = input.trim()
    if (!text) return
    const answer = /elegante|fiesta|formal/i.test(text) ? 'Para un look elegante, prueba un saco con pantalón de corte recto y accesorios discretos.' : /casual|diario/i.test(text) ? 'Para el día a día, combina un básico cómodo con pantalón recto y zapatillas.' : 'Puedes empezar con una prenda básica y añadir una capa o accesorio que refleje tu estilo. ¿Prefieres algo casual o elegante?'
    setMessages(previous => [...previous, { from: 'user', text }, { from: 'bot', text: answer }])
    setInput('')
  }
  return <div className="style-chat">{open && <section id="style-chat-panel" className="chat-panel" aria-label="Asistente de estilo"><div className="chat-heading"><div><strong>Tu asistente Vicky ✦</strong><span>Inspiración para tu estilo</span></div><button aria-label="Cerrar chat" onClick={() => setOpen(false)}>×</button></div><div className="chat-messages" aria-live="polite">{messages.map((message, index) => <p className={`chat-message ${message.from}`} key={index}>{message.text}</p>)}</div><form className="chat-form" onSubmit={send}><input aria-label="Escribe tu mensaje" placeholder="Cuéntame qué buscas..." value={input} onChange={event => setInput(event.target.value)} /><button aria-label="Enviar mensaje">→</button></form><small>Respuestas de muestra para explorar la interfaz.</small></section>}<button className="chat-toggle" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="style-chat-panel" aria-label={open ? 'Cerrar asistente de estilo' : 'Abrir asistente de estilo'}><span className="chat-toggle-icon" aria-hidden="true">✦</span><span><strong>Chat de estilo</strong><small>¿Te ayudo con tu look?</small></span></button></div>
}
