import { defineConfig } from '@rsbuild/core';

// Two pages: the download list at / and the installer at /install/; the
// entry names are where their HTML goes.
export default defineConfig({
  source: {
    entry: { index: './src/pages/download.ts', 'install/index': './src/pages/install.ts' },
  },
  html: {
    template: './src/template.html',
    title: ({ entryName }) => (entryName === 'index' ? 'Teasi Maps' : 'Teasi Map Installer'),
  },
  output: { cleanDistPath: true, legalComments: 'none' },
  server: {
    // npm run dev: the map list and the zips from the real server (or MAPS=...)
    proxy: { '/maps': { target: process.env.MAPS ?? 'https://maps.kabel2.net', changeOrigin: true } },
  },
});
