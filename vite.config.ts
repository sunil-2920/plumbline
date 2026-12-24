import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'

// Phones only allow camera access over https, so `npm run dev:phone` uses a self-signed certificate.
export default defineConfig(({ mode }) => ({
  define: { __BUILT__: JSON.stringify(new Date().toISOString().slice(0, 16)) }, // names the version in mistake reports
  base: './', // relative paths, so the build works at any address, including github.io/<name>/
  plugins: [react(), ...(mode === 'phone' ? [basicSsl()] : [])],
  server: { port: mode === 'phone' ? 5200 : 5199, strictPort: true },
  test: { environment: 'node' },
}))
