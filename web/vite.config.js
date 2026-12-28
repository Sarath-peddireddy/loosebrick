import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// while changing the screens: npm run dev, with the python server running beside it
export default defineConfig({ plugins: [react()], server: { proxy: { '/api': 'http://127.0.0.1:4100' } } });
