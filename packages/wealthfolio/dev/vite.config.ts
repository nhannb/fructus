// Preview only (npm run preview): serves dev/ with React and the UI kit bundled in, unlike the add-on build.
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({ root: __dirname, plugins: [react(), tailwindcss()], server: { port: Number(process.env.PORT ?? 5174) } });
