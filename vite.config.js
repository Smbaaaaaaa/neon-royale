import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  plugins: [react()],
  // Optionaler Host für die Vorschau-Umgebung; wird pro Prozess gesetzt, nicht fest hinterlegt.
  server: process.env.VITE_ALLOWED_HOST ? { allowedHosts: [process.env.VITE_ALLOWED_HOST] } : undefined,
})
