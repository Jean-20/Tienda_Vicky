import { writeFileSync } from 'node:fs'

// Run with the actual Render URL after creating its service.
const input = process.argv[2]
if (!input) throw new Error('Uso: node scripts/configure-vercel.mjs https://TU-SERVICIO.onrender.com')
const backend = new URL(input)
if (backend.protocol !== 'https:' || !backend.hostname.endsWith('.onrender.com') || backend.username || backend.password || backend.pathname !== '/' || backend.search || backend.hash) {
  throw new Error('Usa el origen HTTPS del backend Render, sin credenciales ni rutas.')
}
const configuration = {
  $schema: 'https://openapi.vercel.sh/vercel.json',
  framework: 'vite',
  buildCommand: 'npm run build',
  outputDirectory: 'dist',
  rewrites: [{ source: '/api/:path*', destination: `${backend.origin}/api/:path*` }],
}
writeFileSync(new URL('../vercel.json', import.meta.url), JSON.stringify(configuration, null, 2) + '\n')
console.log('Configuración Vercel creada con proxy /api hacia Render.')
