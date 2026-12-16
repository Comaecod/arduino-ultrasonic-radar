import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vite dev server runs on port 5173.
// The Node backend (Socket.IO + HTTP) runs on port 3000.
// During development, the React app connects to the backend directly
// at http://localhost:3000 (CORS is enabled on the backend).
export default defineConfig({
  plugins: [react()],
  root: '.',
  server: {
    port: 5173,
    open: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
