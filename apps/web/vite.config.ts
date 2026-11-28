import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type PluginOption } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';
// EXPERIMENTAL (Live AR Classroom): serves the 8th Wall engine binary at /vendor/8thwall/
import { eighthWallEngine } from './src/experimental/ar-classroom/spatial/vite-plugin-8thwall';

// The repo-root .env is shared by server and web (only VITE_* reaches the browser).
const ENV_DIR = '../..';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ENV_DIR, '');
  const https = env.VITE_DEV_HTTPS === '1';
  const apiPort = env.SERVER_PORT || '8787';
  const plugins: PluginOption[] = [react(), eighthWallEngine(fileURLToPath(new URL('../..', import.meta.url)))];
  if (https) plugins.push(basicSsl());

  return {
    envDir: ENV_DIR,
    plugins,
    resolve: {
      // One copy of each: duplicated React/Three break hooks and R3F ("Invalid hook call", "Multiple instances of Three.js").
      dedupe: ['react', 'react-dom', 'three', '@react-three/fiber', '@react-three/drei', 'postprocessing'],
    },
    optimizeDeps: {
      // Pre-bundle heavy 3D deps up front so Vite never re-optimizes (and full-reloads) mid-session.
      include: [
        'three',
        '@react-three/fiber',
        '@react-three/drei',
        '@react-three/postprocessing',
        '@react-three/rapier',
        'postprocessing',
        'n8ao',
        'maath',
        'zod',
      ],
    },
    server: {
      host: true, // listen on the LAN so phones can connect
      port: 5173,
      proxy: { '/api': { target: `http://localhost:${apiPort}`, changeOrigin: false } },
    },
    preview: { host: true, port: 4173, proxy: { '/api': { target: `http://localhost:${apiPort}` } } },
    build: {
      target: 'es2022',
      chunkSizeWarningLimit: 1600,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/three')) return 'three';
            if (id.includes('@react-three')) return 'r3f';
            return undefined;
          },
        },
      },
    },
  };
});
