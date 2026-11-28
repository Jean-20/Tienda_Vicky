import { useEffect, useRef, useState } from 'react'
import { StoreContext } from './store'
import { categories } from '../Data/products'
import { api } from '../api'

function read(key) { try { const data=JSON.parse(localStorage.getItem(key)); return Array.isArray(data)?data:[] } catch { return [] } }
export function StoreProvider({ children }) {
  const [products,setProducts]=useState([])
  const [cart,setCart]=useState(()=>read('vicky-cart'))
  const [favorites,setFavorites]=useState(()=>read('vicky-favorites'))
  const [user,setUser]=useState(null)
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(true)
  const mutation=useRef(false)
  useEffect(()=>{
    let active=true
    async function init() {
      try {
        const catalog=await api('/products')
        if(active) setProducts(catalog.products)
        const {user}=await api('/auth/me').catch(error=>{if(error.status===401)return {user:null};throw error})
        if(user) {
          const [bag,saved]=await Promise.all([api('/cart'),api('/favorites')])
          if(active){setUser(user);setCart(bag.cart);setFavorites(saved.favorites)}
        }
      } catch(error) {if(active)setNotice(error.message)}
      finally {if(active)setBusy(false)}
    }
    init()
    return ()=>{active=false}
  },[])
  useEffect(()=>{
    if(user || busy)return
    try{localStorage.setItem('vicky-cart',JSON.stringify(cart));localStorage.setItem('vicky-favorites',JSON.stringify(favorites))}catch{/* Guest storage is optional. */}
  },[cart,favorites,user,busy])
  useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(''),7000);return()=>clearTimeout(timer)},[notice])
  async function authenticate(credentials,register) {
    const {user}=await api(register?'/auth/register':'/auth/login',{method:'POST',body:credentials})
    const [bag,saved]=await Promise.all([api('/cart'),api('/favorites')])
    const merged=bag.cart.slice()
    for(const item of cart){
      const existing=merged.find(i=>i.key===item.key)
      if(existing)existing.quantity=Math.min(10,existing.quantity+item.quantity)
      else merged.push(item)
    }
    let restored=bag.cart
    try{await api('/cart',{method:'PUT',body:merged});restored=merged}catch(error){setNotice(`Ingresaste a tu cuenta. ${error.message}`)}
    const mergedFavorites=[...new Set([...saved.favorites,...favorites])]
    for(const id of favorites)await api(`/favorites/${encodeURIComponent(id)}`,{method:'PUT',body:{active:true}}).catch(()=>{})
    setUser(user);setCart(restored);setFavorites(mergedFavorites)
    try{localStorage.removeItem('vicky-cart');localStorage.removeItem('vicky-favorites')}catch{/* optional */}
  }
  async function logout(){
    if(mutation.current)return
    try{await api('/auth/logout',{method:'POST'});setUser(null);setCart([]);setFavorites([])}catch(error){setNotice(error.message)}
  }
  async function saveCart(next,message) {
    if(mutation.current || busy)return
    mutation.current=true;setBusy(true)
    try{if(user)await api('/cart',{method:'PUT',body:next});setCart(next);if(message)setNotice(message)}
    catch(error){setNotice(error.message)}finally{mutation.current=false;setBusy(false)}
  }
  function add(product,size,color){
    const key=`${product.id}-${size}-${color}`
    const existing=cart.find(i=>i.key===key)
    const amount=(existing?.quantity||0)+1
    const variant=product.variants?.find(v=>v.size===size && v.color===color)
    if(!variant || amount>variant.stock || amount>10){setNotice('No hay suficiente stock para esa talla y color.');return}
    saveCart(existing?cart.map(i=>i.key===key?{...i,quantity:amount}:i):[...cart,{key,id:product.id,size,color,quantity:1}],'Prenda añadida a tu bolsa.')
  }
  const quantity=(key,amount)=>{if(amount>=1&&amount<=10)saveCart(cart.map(i=>i.key===key?{...i,quantity:amount}:i))}
  const remove=key=>saveCart(cart.filter(i=>i.key!==key))
  async function toggleFavorite(id){
    if(mutation.current || busy)return
    mutation.current=true
    try{const active=!favorites.includes(id);if(user)await api(`/favorites/${encodeURIComponent(id)}`,{method:'PUT',body:{active}});setFavorites(prev=>active?[...prev,id]:prev.filter(i=>i!==id))}
    catch(error){setNotice(error.message)}finally{mutation.current=false}
  }
  const clear=()=>{setCart([]);api('/products').then(data=>setProducts(data.products)).catch(()=>{})}
  const count=cart.reduce((sum,i)=>sum+i.quantity,0)
  const total=cart.reduce((sum,i)=>sum+(products.find(p=>p.id===i.id)?.price||0)*i.quantity,0)
  return <StoreContext.Provider value={{products,categories,cart,favorites,user,authenticate,logout,toggleFavorite,add,quantity,remove,count,total,clear,busy}}>{children}<div className={`toast ${notice?'visible':''}`} role="status">{notice}</div></StoreContext.Provider>
}
