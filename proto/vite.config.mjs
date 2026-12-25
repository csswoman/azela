import path from 'node:path';
import tailwind from 'tailwindcss';
import autoprefixer from 'autoprefixer';
import fs from 'node:fs';
const src = path.resolve(import.meta.dirname, '../src');
const stub = path.resolve(import.meta.dirname, 'stubs.tsx');
const STUBS = ['@/hooks/useGuest','@/i18n/LanguageContext','@/lib/supabase','@/hooks/useCycleInfo','@/features/export/useMedicalReport','./SaveVisitObservation','next/navigation'];


const tw = (await import('../tailwind.config.ts')).default;
export default {
  root: import.meta.dirname, base: './', publicDir: false,
  define: { 'process.env': '({})' },
  esbuild: { jsx: 'automatic' },
  plugins: [{ name:'stubs', enforce:'pre', resolveId(id){ if (STUBS.some((x)=>id===x||id===x.replace('@/',src+'/'))) return stub; if (id==='next/link') return path.resolve(import.meta.dirname,'link.tsx'); if (id==='next/image') return path.resolve(import.meta.dirname,'image.tsx'); } },
    { name:'plain-tags', enforce:'post', transformIndexHtml:(h)=>h.replace('type="module" crossorigin','defer').replace(' crossorigin','') },
    { name:'rel', enforce:'post', generateBundle(_, b){ for (const f of Object.values(b)) if (f.code) f.code = f.code.replace(/(["'`])\/(hero-women|landing\/|logo|recipes\/)/g,'$1$2'); } }],
  resolve: { alias: [{ find:'@', replacement: src }] },
  css: { postcss: { plugins: [tailwind({ ...tw, content:[src+'/features/{landing,cycle,planner,skincare,dashboard}/**/*.tsx', src+'/features/health/visit/**/*.tsx', src+'/components/ui/**/*.{ts,tsx}', import.meta.dirname+'/*.tsx'] }), autoprefixer()] } },
  build: { cssCodeSplit: false, outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 4000, target:'es2022', modulePreload:false, rollupOptions:{ onwarn(w,d){ if(w.code!=='MODULE_LEVEL_DIRECTIVE') d(w); }, output:{ format:'iife', entryFileNames:'app.js', assetFileNames:'[name][extname]' } } },
};
