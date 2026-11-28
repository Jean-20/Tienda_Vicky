import { useState } from 'react'
import { useStore } from '../../Context/store'
import { navigate } from '../../Hooks/useRoute'
import Icon from '../UI/Icon'
export default function Header({ home }) {
  const { count, favorites } = useStore()
  const [menu, setMenu] = useState(false)
  const [search, setSearch] = useState(false)
  const [query, setQuery] = useState('')
  return <><header className={`header ${home ? 'over-hero' : ''} ${menu || search ? 'expanded' : ''}`}>
    <a className="brand" href="#/" aria-label="Vicky, inicio">vicky<span>EST. 2026</span></a>
    <nav className={menu ? 'nav open' : 'nav'} aria-label="Navegación principal" onClick={() => setMenu(false)}>
      <a href="#/">Home</a>
      <a href="#/hombre">Hombre</a>
      <a href="#/mujer">Mujer</a>
      <a href="#/nosotros">Nosotros</a><a className="mobile-account" href="#/login">Mi cuenta</a>
    </nav>
    <div className="header-actions"><button className="icon-button" aria-label="Buscar prendas" aria-expanded={search} onClick={() => { setSearch(!search); setMenu(false) }}><Icon name="search" /></button><a className="icon-button account-link" href="#/login" aria-label="Mi cuenta"><Icon name="user" /></a><a className="icon-button favorites-link" href="#/favoritos" aria-label={`Favoritos, ${favorites.length}`}><Icon name="heart" /></a><a className="bag-link" href="#/carrito" aria-label={`Bolsa, ${count} prendas`}><Icon name="bag" /><span>({count})</span></a><button className="icon-button menu-button" aria-label="Abrir menú" aria-expanded={menu} onClick={() => { setMenu(!menu); setSearch(false) }}><Icon name={menu ? 'close' : 'menu'} /></button></div>
    {search && <form className="search-panel" onSubmit={e => { e.preventDefault(); navigate(`/productos?q=${encodeURIComponent(query)}`); setSearch(false) }}><Icon name="search" /><input autoFocus aria-label="Buscar en el catálogo" placeholder="Encuentra tu próxima prenda favorita…" value={query} onChange={e => setQuery(e.target.value)} /><button type="submit">Buscar →</button><button type="button" aria-label="Cerrar búsqueda" onClick={() => setSearch(false)}><Icon name="close" /></button></form>}
  </header></>
}
