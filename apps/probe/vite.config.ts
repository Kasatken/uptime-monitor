import { defineConfig } from 'vite';

// One self-contained file: copy it to any server with Node 24 and run, no npm install.
export default defineConfig({
  build: {
    ssr: 'src/main.ts',
    outDir: 'dist',
    target: 'node24',
    minify: false,
    rollupOptions: { output: { entryFileNames: 'vigil-probe.mjs' } },
  },
  ssr: { noExternal: true },
});
