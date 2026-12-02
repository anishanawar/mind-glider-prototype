import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { gliderApi } from './server/api.ts'

export default defineConfig(({ mode }) => {
  // Server-side only: the key is never exposed to browser code.
  const key = loadEnv(mode, process.cwd(), 'ANTHROPIC_').ANTHROPIC_API_KEY
  if (key) process.env.ANTHROPIC_API_KEY = key
  return { plugins: [react(), gliderApi()] }
})
