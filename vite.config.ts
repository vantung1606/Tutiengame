import { defineConfig } from 'vite';
/** số bản để người chơi đối chiếu, giờ Việt Nam */
const ver = new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 16).replace(/(\d+)-(\d+)-(\d+)T/, '$3/$2/$1 ');
export default defineConfig({ define: { __VER__: JSON.stringify(ver) }, base: './', build: { target: 'es2022', chunkSizeWarningLimit: 1500, assetsInlineLimit: 0, rollupOptions: { output: { manualChunks: (id: string) => (id.includes('node_modules/three') ? 'three' : undefined) } } } });
