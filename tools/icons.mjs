// Рисует иконки приложения из одного SVG. Запуск: node tools/icons.mjs (нужен Playwright)
import { createRequire } from 'node:module';
import { existsSync, mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const ship = (c1 = '#fff', c2 = '#CFE0FF', c3 = '#2F6BFF', f = '#9DBEFF') => `<g transform="rotate(38 60 90)"><path d="M46 126h28c1 18-7 28-14 44-7-16-15-26-14-44z" fill="${f}"/><path d="M34 74 12 106c-3 5-3 12-1 20l25-13zM86 74l22 32c3 5 3 12 1 20l-25-13z" fill="${c2}"/><path d="M60 4c20 18 30 42 30 68 0 18-4 34-10 48H40C34 106 30 90 30 72 30 46 40 22 60 4z" fill="${c1}"/><circle cx="60" cy="62" r="13" fill="${c3}"/></g>`;
const bg = '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4C85FF"/><stop offset=".5" stop-color="#1F4FDB"/><stop offset="1" stop-color="#0A1A4A"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/>';
const svg = (scale, back, s = ship()) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100%" height="100%">${back ? bg : ''}<g transform="translate(50 50) scale(${scale}) translate(-60 -86)">${s}</g></svg>`;
const b = await chromium.launch(), p = await b.newPage();
const shot = async (path, size, html, color = 'transparent', h = size) => { mkdirSync(path.replace(/\/[^/]+$/, ''), { recursive: true }); await p.setViewportSize({ width: size, height: h }); await p.setContent(`<body style="margin:0;background:${color};width:${size}px;height:${h}px;display:grid;place-items:center">${html}</body>`); await p.screenshot({ path, omitBackground: true }); };
await shot('public/icon-180.png', 180, svg(.44, true)); await shot('public/icon-192.png', 192, svg(.44, true)); await shot('public/icon-512.png', 512, svg(.44, true)); await shot('public/icon-maskable-512.png', 512, svg(.35, true));
const res = 'android/app/src/main/res';
if (existsSync(res)) {
  for (const [d, k] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) {
    await shot(`${res}/mipmap-${d}/ic_launcher.png`, 48 * k, `<div style="width:100%;height:100%;border-radius:22%;overflow:hidden">${svg(.42, true)}</div>`);
    await shot(`${res}/mipmap-${d}/ic_launcher_round.png`, 48 * k, `<div style="width:100%;height:100%;border-radius:50%;overflow:hidden">${svg(.38, true)}</div>`);
    await shot(`${res}/mipmap-${d}/ic_launcher_foreground.png`, 108 * k, svg(.28, false));
    await shot(`${res}/mipmap-${d}/ic_launcher_background.png`, 108 * k, `<svg viewBox="0 0 100 100" width="100%" height="100%">${bg}</svg>`);
    await shot(`${res}/drawable-${d}/ic_stat_forged.png`, 24 * k, svg(.52, false, ship('#fff', '#fff', '#fff', '#fff')));
  }
  await shot(`${res}/drawable-nodpi/splash_logo.png`, 576, svg(.3, false));
}
const ios = 'ios/App/App/Assets.xcassets/AppIcon.appiconset';
if (existsSync(ios)) await shot(`${ios}/AppIcon-512@2x.png`, 1024, svg(.44, true));
await b.close();
