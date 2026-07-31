import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// 해시 라우팅 + 상대 경로 base 로 GitHub Pages 하위 경로에서도 그대로 동작합니다.
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
})
