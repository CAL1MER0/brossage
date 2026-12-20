// Renders icons/icon.svg to the PNG sizes iPhone and the manifest need.
// Usage: node tools/render-icons.cjs   (needs Playwright with Chromium)
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const svg = fs.readFileSync(path.join(root, 'icons/icon.svg'), 'utf8');
const sizes = { 'apple-touch-icon.png': 180, 'icon-192.png': 192, 'icon-512.png': 512 };

(async () => {
  const browser = await chromium.launch();
  for (const [file, size] of Object.entries(sizes)) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    const sized = svg.replace('<svg ', `<svg width="${size}" height="${size}" `);
    await page.setContent(`<html><body style="margin:0">${sized}</body></html>`);
    await page.screenshot({ path: path.join(root, 'icons', file), omitBackground: false });
    await page.close();
    console.log(`icons/${file} (${size}×${size})`);
  }
  await browser.close();
})();
