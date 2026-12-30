import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

const root = process.cwd();
const outDir = path.join(root, 'dist-gas');
const targetDir = path.join(root, 'apps-script');
const targetHtml = path.join(targetDir, 'Index.html');

console.log('1) Building single-bundle KasSekolah app for Google Apps Script...');
execSync('npx vite build --config vite.appsscript.config.ts', {
  stdio: 'inherit',
  cwd: root,
});

const jsPath = path.join(outDir, 'app.js');
const cssPath = path.join(outDir, 'app.css');

if (!fs.existsSync(jsPath)) {
  throw new Error('Build gagal: dist-gas/app.js tidak ditemukan.');
}

const jsCode = fs.readFileSync(jsPath, 'utf8');
const cssCode = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, 'utf8') : '';

// Prevent accidental </script> termination inside inline <script>
const safeJs = jsCode.replace(/<\/script/gi, '<\\/script');
const safeCss = cssCode.replace(/<\/style/gi, '<\\/style');

const finalHtml = `<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>KasSekolah — Pembayaran SPP &amp; Uang Kegiatan</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
      rel="stylesheet"
    />
    <style>${safeCss}</style>
  </head>
  <body class="bg-[#EEF4FC] text-[#0F172A] antialiased selection:bg-[#1D4ED8]/15 selection:text-[#0F2952]">
    <div id="root"></div>
    <script>${safeJs}</script>
  </body>
</html>
`;

fs.mkdirSync(targetDir, { recursive: true });
fs.writeFileSync(targetHtml, finalHtml, 'utf8');

// Clean up temporary build directory
fs.rmSync(outDir, { recursive: true, force: true });

const stats = fs.statSync(targetHtml);
console.log(
  `2) Berhasil membuat apps-script/Index.html (${(stats.size / 1024).toFixed(1)} KB)`
);
