import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

const previewAssets = [
  'rangvio.svg',
  'assets/rangvio-shop-urban.webp',
  'assets/rangvio-editorial.webp',
  'assets/rangvio-pass.webp',
  'assets/rangvio-hero-still.webp',
  'assets/rangvio-hero-motion.mp4',
  'assets/type/barlow-condensed-bold.ttf',
  'assets/type/barlow-license.txt',
];

const copyPreviewAssets = {
  name: 'rangvio-preview-assets',
  generateBundle() {
    for (const fileName of previewAssets) {
      const source = new URL(`./web/public/${fileName}`, import.meta.url);
      this.emitFile({ type: 'asset', fileName, source: readFileSync(source) });
    }
  },
};

export default defineConfig(({ mode }) => {
  const preview = mode === 'sales-preview';
  return {
    root: 'web',
    ...(preview && { publicDir: false, plugins: [copyPreviewAssets] }),
    esbuild: { jsx: 'automatic' },
    build: { outDir: preview ? '../dist-preview' : '../dist', emptyOutDir: true },
    server: { host: '127.0.0.1', proxy: { '/api': 'http://127.0.0.1:4173' } },
  };
});
