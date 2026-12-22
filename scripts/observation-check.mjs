// Run after build:single. Set CHROME to a local Chromium executable.
import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { mkdir, readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const output = resolve(process.argv[2] || 'dist-single/checks');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME });
try {
  for (const mobile of [false, true]) {
    const viewport = mobile ? { width: 390, height: 844 } : { width: 1152, height: 720 };
    const page = await browser.newPage({ viewport, isMobile: mobile, hasTouch: mobile });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(60000);
    await page.goto(pathToFileURL(resolve('dist-single/index.html')).href);
    const click = label => page.getByText(label, { exact: true }).click();
    await click('Explore in 3D');
    await page.waitForSelector('.lens-head strong:not(:empty)');
    const path = resolve(output, String(viewport.width));
    await page.screenshot({ path: path + '-macro.png' });
    const download = page.waitForEvent('download');
    await click('Photo');
    await (await download).saveAs(path + '-photo.png');
    const photo = await readFile(path + '-photo.png');
    assert.equal(photo.subarray(1, 4).toString(), 'PNG');
    assert.ok(photo.length > 10000);
    await click('Next');
    await click('Tank');
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path + '-tank.png' });
    await page.locator('.lens-head').getByText('Back', { exact: true }).click();
    await click('New Game');
    await click('Open the shop!');
    await page.locator('.lens-head').waitFor({ state: 'detached' });
    assert.deepEqual(errors, []);
    await page.close();
    console.log('Observation passed at width', viewport.width);
  }
} finally {
  await browser.close();
}
