import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import JSZip from 'jszip';
import path from 'path';
import {defineConfig, type ResolvedConfig} from 'vite';
import {INFO_PAGES} from './src/data/pages';
import {TOOLS} from './src/data/tools';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function addDirToZip(
  zip: JSZip,
  rootDir: string,
  relDir: string,
  options: {excludeTopDirs?: Set<string>; excludeNames?: Set<string>} = {}
): void {
  const absDir = relDir ? path.resolve(rootDir, relDir) : rootDir;
  if (!fs.existsSync(absDir)) return;
  const entries = fs.readdirSync(absDir, {withFileTypes: true});
  for (const entry of entries) {
    if (options.excludeNames?.has(entry.name)) continue;
    const relPath = relDir ? `${relDir}/${entry.name}` : entry.name;
    if (!relDir && options.excludeTopDirs?.has(entry.name)) continue;
    const fullPath = path.resolve(rootDir, relPath);
    if (entry.isDirectory()) {
      addDirToZip(zip, rootDir, relPath, options);
    } else if (entry.isFile()) {
      zip.file(relPath, fs.readFileSync(fullPath));
    }
  }
}

async function createSourceZipBuffer(rootDir: string): Promise<Uint8Array> {
  const zip = new JSZip();
  const rootFiles = [
    'index.html',
    'package.json',
    'package-lock.json',
    'tsconfig.json',
    'vite.config.ts',
    '.env.example',
    '.gitignore',
    'metadata.json',
    'README.md',
  ];
  for (const fileName of rootFiles) {
    const absPath = path.resolve(rootDir, fileName);
    if (fs.existsSync(absPath) && fs.statSync(absPath).isFile()) {
      zip.file(fileName, fs.readFileSync(absPath));
    }
  }
  addDirToZip(zip, rootDir, '.github');
  addDirToZip(zip, rootDir, 'public');
  addDirToZip(zip, rootDir, 'src');
  return zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: {level: 6},
  });
}

async function createStaticSiteZipBuffer(distDir: string): Promise<Uint8Array> {
  const zip = new JSZip();
  addDirToZip(zip, distDir, '', {
    excludeTopDirs: new Set(['downloads']),
  });
  return zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: {level: 6},
  });
}

export default defineConfig(() => {
  let resolvedConfig: ResolvedConfig | null = null;

  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      {
        name: 'dev-export-zip-downloads',
        apply: 'serve',
        configureServer(server) {
          server.middlewares.use(async (req, res, next) => {
            const urlPath = (req.url || '').split('?')[0];
            if (urlPath === '/downloads/free-smart-tools-source.zip') {
              try {
                const buf = await createSourceZipBuffer(__dirname);
                res.statusCode = 200;
                res.setHeader('Content-Type', 'application/zip');
                res.setHeader(
                  'Content-Disposition',
                  'attachment; filename="free-smart-tools-source.zip"'
                );
                res.end(Buffer.from(buf));
              } catch (err) {
                next(err);
              }
              return;
            }
            if (urlPath === '/downloads/free-smart-tools-github-pages.zip') {
              try {
                const builtZipPath = path.resolve(
                  __dirname,
                  'dist/downloads/free-smart-tools-github-pages.zip'
                );
                const buf = fs.existsSync(builtZipPath)
                  ? fs.readFileSync(builtZipPath)
                  : Buffer.from(await createStaticSiteZipBuffer(path.resolve(__dirname, 'dist')));
                res.statusCode = 200;
                res.setHeader('Content-Type', 'application/zip');
                res.setHeader(
                  'Content-Disposition',
                  'attachment; filename="free-smart-tools-github-pages.zip"'
                );
                res.end(buf);
              } catch (err) {
                next(err);
              }
              return;
            }
            next();
          });
        },
      },
      {
        name: 'generate-seo-pages-and-sitemap',
        apply: 'build',
        configResolved(config) {
          resolvedConfig = config;
        },
        async closeBundle(error?: Error): Promise<void> {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const baseIndexPath = path.resolve(distDir, 'index.html');
          if (!fs.existsSync(baseIndexPath)) {
            return;
          }
          const rawBase = resolvedConfig?.base || '/';
          const normalizedBase = rawBase === '/' ? '/' : `/${rawBase.replace(/^\/+|\/+$/g, '')}/`;
          const basePrefix = normalizedBase === '/' ? '' : normalizedBase.slice(0, -1);

          let baseHtml = fs.readFileSync(baseIndexPath, 'utf-8');
          if (basePrefix) {
            baseHtml = baseHtml.replace('href="/favicon.svg"', `href="${basePrefix}/favicon.svg"`);
            fs.writeFileSync(baseIndexPath, baseHtml, 'utf-8');
          }

          const rawAppUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
          const hasValidOrigin = /^https?:\/\//i.test(rawAppUrl) && !rawAppUrl.includes('MY_APP_URL');
          const gscToken = (
            process.env.VITE_GSC_VERIFICATION ||
            process.env.GSC_VERIFICATION ||
            ''
          ).trim();

          if (gscToken) {
            const gscTag = `<meta name="google-site-verification" content="${escapeHtml(gscToken)}" />`;
            baseHtml = baseHtml.replace('</head>', `    ${gscTag}\n  </head>`);
            fs.writeFileSync(baseIndexPath, baseHtml, 'utf-8');
          }

          const prioritySlugs = new Set([
            'image-compressor',
            'image-resizer',
            'jpg-to-pdf',
            'pdf-compressor',
            'pdf-merger',
            'pdf-splitter',
            'pdf-to-jpg',
            'png-to-jpg',
            'webp-converter',
            'word-counter',
            'qr-generator',
            'age-calculator',
            'percentage-calc',
            'image-cropper',
            'heic-to-jpg',
          ]);

          const staticEntries = [
            ...TOOLS.map((t) => ({
              slug: t.slug,
              title: t.seoTitle,
              description: t.seoDescription,
              priority: prioritySlugs.has(t.slug) ? '0.9' : '0.8',
            })),
            ...INFO_PAGES.map((p) => ({
              slug: p.slug,
              title: p.seoTitle,
              description: p.seoDescription,
              priority: p.slug === 'about' || p.slug === 'contact' ? '0.6' : '0.5',
            })),
          ];

          for (const entry of staticEntries) {
            const safeTitle = escapeHtml(entry.title);
            const safeDesc = escapeHtml(entry.description);
            let pageHtml = baseHtml
              .replace(/<title>[\s\S]*?<\/title>/, `<title>${safeTitle}</title>`)
              .replace(
                /<meta name="description" content="[^"]*"\s*\/?>/,
                `<meta name="description" content="${safeDesc}" />`
              )
              .replace(
                /<meta property="og:title" content="[^"]*"\s*\/?>/,
                `<meta property="og:title" content="${safeTitle}" />`
              )
              .replace(
                /<meta property="og:description" content="[^"]*"\s*\/?>/,
                `<meta property="og:description" content="${safeDesc}" />`
              )
              .replace(
                /<meta name="twitter:title" content="[^"]*"\s*\/?>/,
                `<meta name="twitter:title" content="${safeTitle}" />`
              )
              .replace(
                /<meta name="twitter:description" content="[^"]*"\s*\/?>/,
                `<meta name="twitter:description" content="${safeDesc}" />`
              );

            if (hasValidOrigin) {
              const canonicalTag = `<link rel="canonical" href="${escapeHtml(rawAppUrl)}${basePrefix}/${entry.slug}" />`;
              pageHtml = pageHtml.replace('</head>', `    ${canonicalTag}\n  </head>`);
            }

            const routeDir = path.resolve(distDir, entry.slug);
            fs.mkdirSync(routeDir, {recursive: true});
            fs.writeFileSync(path.resolve(routeDir, 'index.html'), pageHtml, 'utf-8');
          }

          // GitHub Pages static fallback, /export noindex shell, & Jekyll bypass
          const exportTitle = 'Export Source Code & GitHub Pages ZIP | Free Smart Tools';
          const exportDesc =
            'Download complete source code or pre-built GitHub Pages static website ZIP packages for Free Smart Tools.';
          const exportHtml = baseHtml
            .replace(/<title>[\s\S]*?<\/title>/, `<title>${exportTitle}</title>`)
            .replace(
              /<meta name="description" content="[^"]*"\s*\/?>/,
              `<meta name="description" content="${exportDesc}" />`
            )
            .replace('</head>', '    <meta name="robots" content="noindex, nofollow" />\n  </head>');
          const exportDir = path.resolve(distDir, 'export');
          fs.mkdirSync(exportDir, {recursive: true});
          fs.writeFileSync(path.resolve(exportDir, 'index.html'), exportHtml, 'utf-8');

          fs.writeFileSync(path.resolve(distDir, '.nojekyll'), '', 'utf-8');
          fs.writeFileSync(path.resolve(distDir, '404.html'), baseHtml, 'utf-8');

          // Write sitemap.xml and robots.txt
          const originPrefix = (hasValidOrigin ? rawAppUrl : '') + basePrefix;
          const urlsXml = [
            `  <url><loc>${originPrefix}/</loc><priority>1.0</priority></url>`,
            ...staticEntries.map(
              (e) => `  <url><loc>${originPrefix}/${e.slug}</loc><priority>${e.priority}</priority></url>`
            ),
          ].join('\n');

          fs.writeFileSync(
            path.resolve(distDir, 'sitemap.xml'),
            `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlsXml}\n</urlset>\n`,
            'utf-8'
          );

          fs.writeFileSync(
            path.resolve(distDir, 'robots.txt'),
            `User-agent: *\nAllow: /\nDisallow: ${basePrefix}/export\nDisallow: ${basePrefix}/downloads/\n\nSitemap: ${originPrefix}/sitemap.xml\n`,
            'utf-8'
          );

          // Generate ZIP archives inside dist/downloads/ for source code and GitHub Pages static upload
          const downloadsDir = path.resolve(distDir, 'downloads');
          fs.mkdirSync(downloadsDir, {recursive: true});
          const [sourceZip, staticZip] = await Promise.all([
            createSourceZipBuffer(__dirname),
            createStaticSiteZipBuffer(distDir),
          ]);
          fs.writeFileSync(path.resolve(downloadsDir, 'free-smart-tools-source.zip'), sourceZip);
          fs.writeFileSync(
            path.resolve(downloadsDir, 'free-smart-tools-github-pages.zip'),
            staticZip
          );
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
