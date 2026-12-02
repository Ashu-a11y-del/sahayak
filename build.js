import { build } from 'esbuild';
import { copyFileSync, mkdirSync, existsSync, readdirSync, statSync, readFileSync } from 'fs';
import { join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { createWriteStream } from 'fs';
import archiver from 'archiver';

const __dirname = resolve(fileURLToPath(import.meta.url), '..');
const isWatch = process.argv.includes('--watch');
const isZip = process.argv.includes('--zip');

const srcDir = join(__dirname, 'src');
const distDir = join(__dirname, 'dist');

function loadEnv() {
  const envPath = join(__dirname, '.env');
  if (!existsSync(envPath)) return {};

  const values = {};
  for (const line of readFileSync(envPath, 'utf-8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const separator = trimmed.indexOf('=');
    if (separator === -1) continue;

    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

const env = loadEnv();

const define = {
  'process.env.NODE_ENV': '"production"',
  'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY || ''),
  'process.env.GROQ_API_KEY': JSON.stringify(env.GROQ_API_KEY || '')
};

async function buildExtension() {
  if (!existsSync(distDir)) {
    mkdirSync(distDir, { recursive: true });
  }

  // Copy manifest.json
  copyFileSync(join(srcDir, 'manifest.json'), join(distDir, 'manifest.json'));

  // Copy assets
  const assetsSrc = join(srcDir, 'assets');
  const assetsDist = join(distDir, 'assets');
  if (existsSync(assetsSrc)) {
    copyRecursive(assetsSrc, assetsDist);
  }

  // Build background service worker
  await build({
    entryPoints: [join(srcDir, 'background/service-worker.js')],
    bundle: true,
    platform: 'node',
    target: 'es2022',
    outfile: join(distDir, 'background/service-worker.js'),
    format: 'esm',
    sourcemap: isWatch,
    external: ['chrome'],
    define
  });

  // Build sidepanel
  await build({
    entryPoints: [join(srcDir, 'sidepanel/app.js')],
    bundle: true,
    platform: 'node',
    target: 'es2022',
    outfile: join(distDir, 'sidepanel/app.js'),
    format: 'esm',
    sourcemap: isWatch,
    external: ['chrome'],
    define
  });

  // Build content scripts
  await build({
    entryPoints: [
      join(srcDir, 'content-scripts/page-reader.js'),
      join(srcDir, 'content-scripts/element-scanner.js'),
      join(srcDir, 'content-scripts/action-executor.js'),
      join(srcDir, 'content-scripts/form-filler.js'),
      join(srcDir, 'content-scripts/screenshot-helper.js')
    ],
    bundle: true,
    platform: 'node',
    target: 'es2022',
    outdir: join(distDir, 'content-scripts'),
    format: 'esm',
    sourcemap: isWatch,
    external: ['chrome'],
    define
  });

  // Build standalone lib bundles (ESM-compatible)
  await build({
    entryPoints: [join(srcDir, 'lib/readability.js')],
    bundle: true,
    platform: 'browser',
    target: 'es2022',
    outfile: join(distDir, 'lib/readability.js'),
    format: 'esm',
    sourcemap: isWatch
  });

  // Copy sidepanel HTML and CSS
  copyFileSync(join(srcDir, 'sidepanel/sidepanel.html'), join(distDir, 'sidepanel/sidepanel.html'));
  copyFileSync(join(srcDir, 'sidepanel/sidepanel.css'), join(distDir, 'sidepanel/sidepanel.css'));

  console.log('Build complete:', distDir);

  if (isZip) {
    await createZip();
  }
}

function copyRecursive(src, dest) {
  if (!existsSync(dest)) {
    mkdirSync(dest, { recursive: true });
  }
  for (const entry of readdirSync(src)) {
    const srcPath = join(src, entry);
    const destPath = join(dest, entry);
    if (statSync(srcPath).isDirectory()) {
      copyRecursive(srcPath, destPath);
    } else {
      copyFileSync(srcPath, destPath);
    }
  }
}

async function createZip() {
  const zipPath = join(__dirname, `sahayak-v${getVersion()}.zip`);
  const output = createWriteStream(zipPath);
  const archive = archiver('zip', { zlib: { level: 9 } });

  return new Promise((resolve, reject) => {
    output.on('close', () => {
      console.log(`ZIP created: ${zipPath} (${archive.pointer()} bytes)`);
      resolve();
    });
    archive.on('error', reject);
    archive.pipe(output);
    archive.directory(distDir, false);
    archive.finalize();
  });
}

function getVersion() {
  const pkg = JSON.parse(readFileSync(join(__dirname, 'package.json'), 'utf-8'));
  return pkg.version;
}

buildExtension().catch(() => process.exit(1));

if (isWatch) {
  console.log('Watching for changes...');
  // Simple watch - rebuild on any file change
  import('fs').then(fs => {
    fs.watch(srcDir, { recursive: true }, (eventType, filename) => {
      if (filename && !filename.endsWith('.map')) {
        console.log(`Change detected: ${filename}`);
        setTimeout(() => buildExtension(), 100);
      }
    });
  });
}