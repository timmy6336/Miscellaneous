const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const art = require('./art.js');
const out = process.argv[2];
const jobs = [
  ['icon.png', art.icon, 1024, false],
  ['android-icon-foreground.png', art.foreground, 512, true],
  ['android-icon-background.png', art.background, 512, false],
  ['android-icon-monochrome.png', art.monochrome, 432, true],
  ['splash-icon.png', art.splash, 1024, true],
  ['favicon.png', art.icon, 48, false],
  ['preview.png', art.icon, 256, false],
];
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const [name, svg, size, transparent] of jobs) {
    await page.setViewportSize({ width: size, height: size });
    const sized = svg.replace('width="1024" height="1024"', `width="${size}" height="${size}"`);
    await page.setContent(`<html><body style="margin:0;background:transparent">${sized}</body></html>`);
    await page.screenshot({ path: `${out}/${name}`, omitBackground: transparent, clip: { x: 0, y: 0, width: size, height: size } });
  }
  // A preview sheet: icon, rounded (launcher-like), circle mask, dark bg, monochrome tint.
  await page.setViewportSize({ width: 1100, height: 300 });
  await page.setContent(`<html><body style="margin:0;display:flex;gap:30px;align-items:center;padding:20px;background:#e9e6e3">
    <div style="width:220px;height:220px">${art.icon.replace('width="1024" height="1024"','width="220" height="220"')}</div>
    <div style="width:220px;height:220px;border-radius:48px;overflow:hidden">${art.icon.replace('width="1024" height="1024"','width="220" height="220"')}</div>
    <div style="width:220px;height:220px;border-radius:50%;overflow:hidden;position:relative">${art.background.replace('width="1024" height="1024"','width="220" height="220"')}<div style="position:absolute;inset:0">${art.foreground.replace('width="1024" height="1024"','width="220" height="220"')}</div></div>
    <div style="width:220px;height:220px;border-radius:50%;background:#2b2b2b;display:flex;align-items:center;justify-content:center"><div style="width:220px;height:220px;filter:brightness(0.8) sepia(1) hue-rotate(80deg)">${art.monochrome.replace('width="1024" height="1024"','width="220" height="220"')}</div></div>
  </body></html>`);
  await page.screenshot({ path: `${out}/sheet.png` });
  await browser.close();
})();
