import puppeteer from 'puppeteer';

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  
  page.on('console', msg => console.log('BROWSER CONSOLE:', msg.text()));
  page.on('pageerror', err => console.log('BROWSER ERROR:', err.toString()));
  
  try {
    await page.goto('http://localhost:1420', { waitUntil: 'networkidle0', timeout: 10000 });
  } catch(e) {
    console.log('Timeout or error loading page', e);
  }
  
  await browser.close();
})();
