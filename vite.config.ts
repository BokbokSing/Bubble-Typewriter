import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

// Independent entry and offline assets; the bubble sea retains its own build.
export default defineConfig(({ mode }) => {
  const xhs = mode === 'xhs';
  const output = resolve(xhs ? 'dist/typewriter-xhs' : 'dist/typewriter');
  return {
    root: 'typewriter', base: './', publicDir: '../public',
    define: {
      'import.meta.env.VITE_EDITION': JSON.stringify(xhs ? 'xhs' : 'web'),
      // React's optional image scheduling heuristic reads this forbidden Web
      // API. Its built-in constant fallback works without device information.
      ...(xhs ? { 'navigator.connection': 'undefined' } : {}),
    },
    plugins: [react(), {
      name: 'typewriter-offline-art', apply: 'build',
      transformIndexHtml: {
        order: 'post',
        handler(html) {
          // Offline containers require classic scripts. Rollup emits a single
          // IIFE; defer preserves the original after-parse execution order.
          return xhs ? html.replace(/<script type="module" crossorigin/g, '<script defer') : html;
        },
      },
      closeBundle() {
        const glyphs = JSON.parse(readFileSync('src/manifests/typewriter.json', 'utf8'));
        const presets = JSON.parse(readFileSync('src/manifests/presets.json', 'utf8'));
        const files = ['sea.webp', 'wand.png', 'jellyfish-m.png', 'butterfly-m.png', 'polished/duck-m.png', 'polished/bottle-body.png', 'polished/bottle-cap.png',
          ...Object.values(glyphs.glyphs).map((g: any) => `typewriter/${g.file}`), `typewriter/${glyphs.combo.file}`,
          ...presets.recipes.map((r: any) => r.variants.find((v: any) => v.key === 'M').file),
        ];
        for (const name of new Set(files)) {
          const destination = resolve(output, 'assets', name);
          mkdirSync(dirname(destination), { recursive: true });
          cpSync(resolve('public/assets', name), destination);
        }
        const licenses: Record<string, string> = {};
        const visit = (directory: string) => {
          for (const entry of readdirSync(directory, { withFileTypes: true })) {
            const path = `${directory}/${entry.name}`;
            if (entry.isDirectory()) visit(path);
            else if (/\.txt$/i.test(path)) licenses[path.replace('public/fonts/', '')] = readFileSync(path, 'utf8');
          }
        };
        visit('public/fonts');
        writeFileSync(resolve(output, 'font-licenses.json'), JSON.stringify(licenses, null, 2));
        // Reassess this release manifest whenever rendering capabilities change.
        if (xhs) cpSync('typewriter/mini_tool.json', resolve(output, 'mini_tool.json'));
      },
    }],
    server: { port: xhs ? 4179 : 4177, fs: { allow: ['..'] } },
    build: {
      outDir: output, emptyOutDir: true, copyPublicDir: false,
      target: ['es2017', 'chrome61'], cssTarget: 'chrome61', modulePreload: false,
      ...(xhs ? { rollupOptions: { output: { format: 'iife', inlineDynamicImports: true } } } : {}),
    },
  };
});
