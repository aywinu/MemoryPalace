/// <reference types="node" />
import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

/**
 * Serves the 8th Wall Engine binary (node_modules/@8thwall/engine-binary/dist) at /vendor/8thwall/ in dev
 * and copies it into the build output, unmodified (as the XR Engine License requires), LICENSE included.
 * Served raw (no Vite transforms) so the engine can lazy-load its own chunks (xr-slam.js, workers).
 */
const TYPES: Record<string, string> = { '.js': 'application/javascript', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.tflite': 'application/octet-stream', '': 'text/plain' };

export function eighthWallEngine(rootDir: string): Plugin {
  const dist = path.resolve(rootDir, 'node_modules/@8thwall/engine-binary/dist');
  return {
    name: 'memorypalace-8thwall-engine',
    configureServer(server) {
      server.middlewares.use('/vendor/8thwall', (req, res, next) => {
        const rel = decodeURIComponent((req.url ?? '/').split('?')[0]!).replace(/^\/+/, '');
        const file = path.resolve(dist, rel);
        if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return next();
        res.setHeader('Content-Type', TYPES[path.extname(file)] ?? 'application/octet-stream');
        res.setHeader('Cache-Control', 'public, max-age=3600');
        res.setHeader('Access-Control-Allow-Origin', '*');
        fs.createReadStream(file).pipe(res);
      });
    },
    writeBundle(options) {
      if (!fs.existsSync(dist) || !options.dir) return;
      fs.cpSync(dist, path.join(options.dir, 'vendor/8thwall'), { recursive: true });
    },
  };
}
