// Browser review of the actual built preview, with its isolated demo data.
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, extname, relative, isAbsolute, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const { chromium } = await import(pathToFileURL(process.env.QED_PLAYWRIGHT_MODULE).href);
const root = resolve('dist-preview');
const output = resolve('ui-review');
await mkdir(output, { recursive: true });
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.svg': 'image/svg+xml', '.png': 'image/png', '.pdf': 'application/pdf' };
const server = createServer(async (req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  let file = resolve(root, '.' + pathname);
  const subpath = relative(root, file);
  if (subpath === '..' || subpath.startsWith('..' + sep) || isAbsolute(subpath)) {
    res.writeHead(404).end(); return;
  }
  let bytes;
  try { bytes = await readFile(file); } catch { file = resolve(root, 'index.html'); bytes = await readFile(file); }
  res.setHeader('Content-Type', mime[extname(file)] || 'application/octet-stream'); res.end(bytes);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true, executablePath: process.env.QED_CHROMIUM_EXECUTABLE });
const report = { pages: [], errors: [], syntheticFlows: [] };
async function capture(page, name, fullPage = true) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1000);
  const metrics = await page.evaluate(() => ({
    viewport: innerWidth, documentWidth: document.documentElement.scrollWidth,
    font: document.fonts.check('16px Pretendard'),
    overflow: [...document.querySelectorAll('body *')].filter(e => {
      const r = e.getBoundingClientRect(); const s = getComputedStyle(e);
      return r.width && s.position !== 'fixed' && (r.right > innerWidth + 1 || r.left < -1) && s.visibility !== 'hidden';
    }).slice(0, 12).map(e => ({ tag: e.tagName, class: e.className, text: e.textContent.slice(0, 60) })),
    primary: [...document.querySelectorAll('.button.primary')].slice(0, 2).map(e => ({ background: getComputedStyle(e).backgroundColor, color: getComputedStyle(e).color })),
  }));
  await page.screenshot({ path: resolve(output, name + '.png'), fullPage });
  if (metrics.documentWidth > metrics.viewport) throw new Error('Page overflow: ' + name);
  report.pages.push({ name, ...metrics });
}
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 1 });
  page.on('pageerror', error => report.errors.push(error.message));
  await page.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.locator('.qed-skip').focus();
  await page.keyboard.press('Enter');
  report.skipLink = await page.locator('#home-content').evaluate(e => e === document.activeElement);
  await page.mouse.click(800, 100);
  for (let y = 0; y < await page.evaluate(() => document.documentElement.scrollHeight); y += 500) { await page.evaluate(y => scrollTo(0, y), y); await page.waitForTimeout(200); }
  report.motion = await page.locator('.qed-home').evaluate(e => ({ progress: e.style.getPropertyValue('--qed-scroll-progress'), proof: e.style.getPropertyValue('--qed-proof-progress') }));
  await page.evaluate(() => scrollTo(0, 0));
  await capture(page, 'home-desktop');
  await page.goto(base + '/?demo=1', { waitUntil: 'networkidle' });
  await page.locator('.p-record').first().waitFor();
  await capture(page, 'workspace-desktop', false);
  report.workspaceButtons = await page.locator('button').allTextContents();
  await page.locator('.p-record').first().click();
  await capture(page, 'students-desktop', false);
  await page.locator('.p-record').first().click();
  await page.locator('.p-detail').waitFor();
  await capture(page, 'feedback-desktop', false);
  await page.goto(base + '/login', { waitUntil: 'networkidle' });
  await capture(page, 'login-desktop');
  await page.getByRole('button', { name: '처음이신가요? 회원가입' }).click();
  await capture(page, 'signup-desktop');
  for (const width of [390, 320, 768]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base, { waitUntil: 'networkidle' });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await capture(page, 'home-' + width);
    await page.goto(base + '/?demo=1', { waitUntil: 'networkidle' });
    await page.locator('.p-record').first().waitFor();
    await capture(page, 'workspace-' + width, false);
    await page.locator('.p-record').first().click();
    await page.locator('.p-record').first().click();
    await page.locator('.p-detail').waitFor();
    await capture(page, 'feedback-' + width, false);
    await page.locator('.p-feedback-item').first().scrollIntoViewIfNeeded();
    await capture(page, 'feedback-reading-' + width, false);
    await page.goto(base + '/login', { waitUntil: 'networkidle' });
    await capture(page, 'login-' + width);
  }
  await page.goto(base, { waitUntil: 'networkidle' });
  report.reducedMotion = await page.evaluate(() => ({ animations: document.getAnimations().length, feedbackTransform: getComputedStyle(document.querySelector('.qed-feedback')).transform, trackDisplay: getComputedStyle(document.querySelector('.qed-scroll-track')).display }));
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base + '/workspace?demo=1', { waitUntil: 'networkidle' });
    await page.getByLabel('예시 체험 계정 전환').selectOption('personal');
    await page.getByRole('button', { name: '사진으로 답안 제출' }).click();
    const title = '합성 통합 검증 ' + width;
    await page.getByLabel('시험 이름').fill(title);
    await page.getByLabel('문제 텍스트').fill('실수 x에서 x²+1의 최솟값을 구하시오.');
    await page.getByLabel('답안 텍스트').fill('x²은 0 이상이고 x=0에서 0이므로 최솟값은 1이다.');
    await page.getByRole('button', { name: '시험 답안 제출' }).click();
    await page.getByRole('heading', { name: title, exact: true }).waitFor();
    await page.getByText('현재 AI 첨삭을 요청할 수 없습니다. 제출 자료는 저장되었습니다.').waitFor();
    await page.getByRole('tab', { name: '제출 자료' }).click();
    await page.getByText('x²은 0 이상이고 x=0에서 0이므로 최솟값은 1이다.', { exact: true }).and(page.locator('span')).waitFor();
    assert.equal(await page.getByRole('button', { name: 'AI 첨삭 요청' }).count(), 0);
    const status = await page.evaluate(async () => (await fetch('/api/product/account/points/purchase', { method: 'POST' })).status);
    assert.equal(status, 503);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    report.syntheticFlows.push({ width, saved: true, aiDisabled: true, purchaseStatus: status });
  }
} finally {
  await writeFile(resolve(output, 'report.json'), JSON.stringify(report, null, 2));
  await browser.close(); server.close();
}
if (!report.skipLink) throw new Error('Skip link did not focus the main content.');
if (report.errors.length) throw new Error('Browser runtime errors: ' + report.errors.join('; '));
console.log(JSON.stringify(report, null, 2));
