import { useEffect, useState } from 'react'
import { StoreContext } from './store'
import { categories, products } from '../Data/products'

function read(key) {
  try { const value = JSON.parse(localStorage.getItem(key)); return Array.isArray(value) ? value : [] }
  catch { return [] }
}

export function StoreProvider({ children }) {
  const [cart, setCart] = useState(() => read('vicky-cart'))
  const [favorites, setFavorites] = useState(() => read('vicky-favorites'))
  const [user, setUser] = useState(null)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    try { localStorage.setItem('vicky-cart', JSON.stringify(cart)); localStorage.setItem('vicky-favorites', JSON.stringify(favorites)) } catch { /* Storage is optional for the front-end demo. */ }
  }, [cart, favorites])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 5000)
    return () => clearTimeout(timer)
  }, [notice])

  const authenticate = async (credentials, register) => { setUser({ name: register ? credentials.name : credentials.email.split('@')[0], email: credentials.email }) }
  const logout = () => setUser(null)
  const add = (product, size, color) => {
    const key = `${product.id}-${size}-${color}`
    const existing = cart.find(i => i.key === key)
    const amount = (existing?.quantity || 0) + 1
    if (amount > 10) { setNotice('Puedes añadir hasta 10 unidades de esta prenda.'); return }
    setCart(existing ? cart.map(i => i.key === key ? { ...i, quantity: amount } : i) : [...cart, { key, id: product.id, size, color, quantity: 1 }])
    setNotice('Prenda añadida a tu bolsa.')
  }

  const quantity = (key, amount) => { if (amount >= 1 && amount <= 10) setCart(cart.map(i => i.key === key ? { ...i, quantity: amount } : i)) }
  const remove = key => setCart(cart.filter(i => i.key !== key))
  const toggleFavorite = id => setFavorites(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id])
  const clear = () => setCart([])

  const count = cart.reduce((sum, i) => sum + i.quantity, 0)
  const total = cart.reduce((sum, i) => sum + (products.find(p => p.id === i.id)?.price || 0) * i.quantity, 0)
  const value = { products, categories, cart, favorites, user, setUser, authenticate, logout, toggleFavorite, add, quantity, remove, count, total, clear, busy: false }

  return <StoreContext.Provider value={value}>{children}<div className={`toast ${notice ? 'visible' : ''}`} role="status">{notice}</div></StoreContext.Provider>
}
