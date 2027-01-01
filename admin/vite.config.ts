import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Le code commun (formulaires, calculs, synchronisation) vient de l'application mobile.
export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'demo' ? [viteSingleFile()] : [])],
  resolve: {
    alias: { '@mobile': new URL('../mobile/src', import.meta.url).pathname },
    extensions: ['.web.ts', '.ts', '.tsx', '.js', '.json'],
    dedupe: ['@turf/area', '@turf/helpers', '@turf/intersect', '@turf/kinks', '@turf/length', '@supabase/supabase-js', 'qrcode-generator'],
  },
  server: { fs: { allow: ['..'] } },
}));
