import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const build = new URL('.site-build/', root);
const staticFiles = [
  'CNAME', 'robots.txt', 'favicon.ico', 'favicon.png', 'placeholder.svg', 'banner.jpg',
  'portfolio.json', 'playables', 'portfolio', 'dist/playables/playable 2/playable.html',
];

for (const file of staticFiles) {
  const target = new URL(file, build);
  await mkdir(new URL('./', target), { recursive: true });
  await cp(new URL(file, root), target, { recursive: true });
}

if (process.argv.includes('--publish-files')) {
  await cp(new URL('assets/', build), new URL('assets/', root), { recursive: true });
  const html = await readFile(new URL('index.html', build), 'utf8');
  await writeFile(new URL('index.html', root), html.replace(/\r\n/g, '\n'));
}
