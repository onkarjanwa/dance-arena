import { defineConfig } from 'vite';

// Bundles the API, the admin CLI and the shared game rules into plain ESM for the runtime image.
// npm packages stay external and are installed in the image with `npm ci --omit=dev`.
export default defineConfig({
  build: {
    ssr: true,
    outDir: 'dist',
    target: 'node22',
    emptyOutDir: true,
    rollupOptions: {
      input: { main: 'src/main.ts', 'admin-cli': 'src/admin-cli.ts' },
      output: { entryFileNames: '[name].js' },
    },
  },
  ssr: { noExternal: ['@dance-arena/core'] },
});
