import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import lightPhotos from './scripts/light-photos.mjs'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), lightPhotos()],
  base: '/digital-museum/',   // GitHub Pages repo name
})
