import { useState } from 'react'
import { useStore } from '../../Context/store'
import { photo } from '../../Data/products'
import Profile from '../Profile/Profile'

export default function Auth({ register }) {
  const { user, authenticate, logout } = useStore()
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  async function submit(event) {
    event.preventDefault()
    if (pending) return
    const data = new FormData(event.currentTarget)
    if (register && data.get('password') !== data.get('confirm')) {
      setError('Las contraseñas no coinciden.')
      return
    }
    setError('')
    setPending(true)
    try {
      await authenticate({ name: data.get('name'), email: data.get('email'), password: data.get('password') }, register)
    } catch (failure) { setError(failure.message) }
    finally { setPending(false) }
  }

  if (user) return <Profile key={user.email} user={user} logout={logout} />
  return (
    <section className="auth-layout">
      <div className="auth-image">
        <img src={photo('photo-1490481651871-ab68de25d43d', 1100)} alt="Selección de prendas y accesorios" />
        <div><span className="eyebrow">BIENVENIDA A TU UNIVERSO</span><h2>El estilo empieza<br />siendo tú.</h2></div>
      </div>
      <div className="auth-form">
        <p><a className="text-link" href="#/">← Volver a la tienda</a></p>
        <span className="eyebrow">EL CLUB VICKY</span>
        <h1>{register ? 'Hagamos match.' : 'Qué bonito verte.'}</h1>
        <p>{register ? 'Crea tu cuenta y encuentra tus nuevos favoritos.' : 'Entra a tu cuenta y sigue donde lo dejaste.'}</p>
        <form onSubmit={submit}>
          {register && <label>Tu nombre<input name="name" autoComplete="name" required minLength={2} maxLength={150} placeholder="¿Cómo te llamas?" /></label>}
          <label>Correo electrónico<input name="email" type="email" autoComplete="email" required placeholder="hola@ejemplo.com" /></label>
          <label>Contraseña<div className="password-input">
            <input name="password" type={showPassword ? 'text' : 'password'} autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 10 : 1} maxLength={128} required placeholder={register ? 'Al menos 10 caracteres' : 'Tu contraseña'} />
            <button type="button" onClick={() => setShowPassword(!showPassword)}>{showPassword ? 'Ocultar' : 'Mostrar'}</button>
          </div></label>
          {register && <>
            <label>Repite tu contraseña<input name="confirm" type={showPassword ? 'text' : 'password'} autoComplete="new-password" minLength={10} maxLength={128} required /></label>
            <label className="consent"><input type="checkbox" required /> Acepto los <a href="#/terminos">términos y condiciones</a>.</label>
          </>}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button" disabled={pending}>{pending ? 'Un momento…' : register ? 'Crear mi cuenta →' : 'Iniciar sesión →'}</button>
        </form>
        <p className="auth-switch">{register ? '¿Ya eres parte de Vicky?' : '¿Es tu primera vez aquí?'} <a href={register ? '#/login' : '#/register'}>{register ? 'Inicia sesión' : 'Crea tu cuenta'}</a></p>
        <p className="demo-note">Tu cuenta guarda tus preferencias y pedidos para que puedas consultarlos al volver.</p>
      </div>
    </section>
  )
}
