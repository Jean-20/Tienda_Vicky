export async function api(path, options = {}) {
  let response
  try {
    response = await fetch(`/api${path}`, { credentials:'same-origin', ...options,
      headers:{'Content-Type':'application/json',...options.headers},
      body:options.body === undefined ? undefined : JSON.stringify(options.body) })
  } catch { throw new Error('No se pudo conectar con la tienda. Intenta nuevamente.') }
  const data = await response.json().catch(()=>({}))
  if (!response.ok) throw Object.assign(new Error(data.error || 'No se pudo completar la operación.'),{status:response.status})
  return data
}
