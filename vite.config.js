import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // WebSocket connection is direct, no proxy needed
    // ESP32 → UDP → WebSocket Server → React App
  }
})
