import { useEffect } from 'react'
import { StoreProvider } from './Context/StoreProvider'
import { useStore } from './Context/store'
import { useRoute } from './Hooks/useRoute'
import Header from './Components/Header/Header'
import Footer from './Components/Footer/Footer'
import Home from './Pages/Home/Home'
import Catalog from './Pages/Catalog/Catalog'
import Product from './Pages/Product/Product'
import Cart from './Pages/Cart/Cart'
import Auth from './Pages/Auth/Auth'
import Checkout from './Pages/Checkout/Checkout'
import Info from './Pages/Info/Info'
import StyleChat from './Components/StyleChat/StyleChat'
import './App.css'
import './extra.css'
import './profile.css'
import './Components/StyleChat/StyleChat.css'

export default function App() {
  return <StoreProvider><AppContent /></StoreProvider>
}

function AppContent() {
  const { user } = useStore()
  const route = useRoute()
  useEffect(() => { window.scrollTo(0, 0); document.title = 'Vicky — Viste tu esencia' }, [route])
  const path = route.split('?')[0]
  const authPage = !user && (path === '/login' || path === '/register' || path === '/cuenta')
  let page
  if (path === '/') page = <Home />
  else if (path === '/productos' || path === '/hombre' || path === '/mujer' || path === '/favoritos') page = <Catalog key={route} favoritesOnly={path === '/favoritos'} gender={path === '/hombre' ? 'Hombre' : path === '/mujer' ? 'Mujer' : undefined} />
  else if (path.startsWith('/producto/')) page = <Product key={path} id={path.split('/')[2]} />
  else if (['/login', '/register', '/cuenta'].includes(path)) page = <Auth key={path} register={path === '/register'} />
  else if (path === '/carrito') page = <Cart />
  else if (path === '/checkout') page = <Checkout />
  else page = <Info path={path} />
  return <><a className="skip-link" href="#main" onClick={e => { e.preventDefault(); document.getElementById('main').focus() }}>Saltar al contenido</a>{!authPage && <Header home={path === '/'} />}<main id="main" tabIndex={-1}>{page}</main>{!authPage && <Footer />}<StyleChat key={user?.id || 'guest'} productId={path.startsWith('/producto/') ? path.split('/')[2] : undefined} /></>
}
