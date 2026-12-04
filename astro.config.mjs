import { createReadStream, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import expressiveCode from 'astro-expressive-code';
import { figures } from './src/lib/figures.mjs';

// Static site: `npm run build` writes plain HTML, CSS and a little JS to dist/.
// Registers the figure plugin (src/lib/figures.mjs) with Astro's Markdown processor.
const figuresIntegration = {
  name: 'figures',
  hooks: {
    'astro:config:setup': ({ config }) => {
      const plugins = config.markdown?.processor?.options?.mdastPlugins;
      if (!Array.isArray(plugins)) {
        throw new Error('figures: this Markdown processor does not accept mdast plugins.');
      }
      plugins.push(figures);
    },
  },
};

// `npm run dev` first builds the site into .dev-index/ to get a search index
// (see "dev:index" in package.json), then starts the live preview.
const devIndex = process.env.DEV_INDEX === '1';

// Serves that index at /pagefind/ in the live preview, so search works there too.
const devSearch = {
  name: 'dev-search',
  hooks: {
    'astro:server:setup': ({ server }) => {
      const root = path.resolve(process.cwd(), '.dev-index/pagefind') + path.sep;
      const types = { '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };
      server.middlewares.use('/pagefind', (req, res, next) => {
        const name = decodeURIComponent((req.url ?? '/').split('?')[0]);
        const file = path.join(root, name);
        if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) return next();
        res.setHeader('Content-Type', types[path.extname(file)] ?? 'application/octet-stream');
        res.setHeader('Cache-Control', 'no-store');
        createReadStream(file).pipe(res);
      });
    },
  },
};

export default defineConfig({
  site: 'https://arviiyer.dev',
  output: 'static',
  outDir: devIndex ? './.dev-index' : './dist',
  // Every page is a folder with an index.html, and every URL ends in a slash.
  // The CloudFront function in infra/site/ relies on this.
  trailingSlash: 'always',
  build: { format: 'directory' },
  // Content Security Policy, written into every page as a <meta> tag. Astro hashes
  // its own scripts and styles, so nothing injected into a page can run.
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self' data:",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'none'",
      ],
      scriptDirective: {
        // 'wasm-unsafe-eval' lets the search index (WebAssembly) load. It does not allow eval().
        resources: ["'self'", "'wasm-unsafe-eval'"],
      },
      styleDirective: {
        // Code blocks set their colors through style attributes. Attributes may be
        // inline; <style> elements and stylesheets still have to match a hash or 'self'.
        resources: ["'self'", { resource: "'unsafe-inline'", kind: 'attribute' }],
      },
    },
  },
  integrations: [
    expressiveCode({
      themes: ['github-dark-default', 'github-light-default'],
      useDarkModeMediaQuery: true,
      // The theme toggle sets data-theme="light|dark" on <html>; code blocks follow it.
      themeCssSelector: (theme) => `[data-theme='${theme.type}']`,
      styleOverrides: {
        borderRadius: '6px',
        codeFontFamily: 'var(--font-mono)',
        codeFontSize: '0.875rem',
        uiFontFamily: 'var(--font-mono)',
      },
    }),
    figuresIntegration,
    devSearch,
    sitemap(),
  ],
});
