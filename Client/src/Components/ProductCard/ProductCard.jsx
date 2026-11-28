import { useStore } from '../../Context/store'
import { colors, money, photo } from '../../Data/products'
import Icon from '../UI/Icon'
export default function ProductCard({ product }) {
  const { favorites, toggleFavorite } = useStore()
  const liked = favorites.includes(product.id)
  return <article className="product-card"><div className="product-picture"><a href={`#/producto/${product.id}`}><img src={photo(product.image, 700)} alt={product.name} loading="lazy" /></a>{product.tag && <span className="product-tag">{product.tag}</span>}<button className={`favorite-button ${liked ? 'selected' : ''}`} aria-label={`${liked ? 'Quitar de' : 'Añadir a'} favoritos: ${product.name}`} aria-pressed={liked} onClick={() => toggleFavorite(product.id)}><Icon name="heart" /></button><a className="quick-shop" href={`#/producto/${product.id}`}>Descubrir prenda <Icon name="arrow" size={18} /></a></div><div className="product-meta"><div><p className="product-category">{product.category}</p><a href={`#/producto/${product.id}`}><h3>{product.name}</h3></a></div><span className="product-price">{money(product.price)}{product.oldPrice && <del>{money(product.oldPrice)}</del>}</span></div><div className="color-dots">{product.colors.map(c => <span key={c} title={c} style={{ background: colors[c] }} />)}<small>{product.colors.length} colores</small></div></article>
}
