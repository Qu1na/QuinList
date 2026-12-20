// v2: captures QuinList demo screens for a full-bleed vertical Short.
const puppeteer = require(process.argv[2]);
const OUT = process.argv[3];
const BASE = 'http://localhost:5174';
const FAKE_NOW = new Date('2026-03-05T10:00:00').getTime();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: 'new',
    args: ['--hide-scrollbars'],
  });
  const page = await browser.newPage();
  const offset = FAKE_NOW - Date.now();
  await page.evaluateOnNewDocument((off) => {
    const _D = Date;
    class D extends _D {
      constructor(...a) { if (a.length === 0) super(_D.now() + off); else super(...a); }
      static now() { return _D.now() + off; }
    }
    window.Date = D;
    if (!localStorage.getItem('quinlist_user')) localStorage.setItem('quinlist_user', 'u1');
  }, offset);

  const DESK = { width: 1440, height: 900, deviceScaleFactor: 2.5 };
  const PORT = { width: 864, height: 1536, deviceScaleFactor: 2.5 };
  const freeze = () => page.addStyleTag({ content: '*{transition:none!important;animation:none!important;caret-color:transparent!important}' });
  const go = async (path, vp) => {
    await page.setViewport(vp);
    await page.goto(BASE + path, { waitUntil: 'networkidle0' });
    await wait(1500);
  };
  const snap = async (name, clip) => {
    await freeze();
    await wait(400);
    await page.screenshot({ path: `${OUT}/${name}.png`, clip });
    console.log('saved', name);
  };


  const NARROW = { width: 640, height: 1138, deviceScaleFactor: 2.5 };
  await go('/app/board/b1', NARROW);
  const sc = await page.evaluate(() => {
    const head=[...document.querySelectorAll('*')].find(n=>n.children.length===0&&n.textContent.trim()==='En proceso');
    let el=head; while(el&&!(el.scrollWidth>el.clientWidth+20&&getComputedStyle(el).overflowX!=='visible')) el=el.parentElement;
    const lr=head.closest('div').getBoundingClientRect();
    let list=head; while(list&&list.getBoundingClientRect().height<120) list=list.parentElement;
    const L=list.getBoundingClientRect();
    if(el) el.scrollLeft += L.x - 24;
    return {scroller: !!el};
  });
  await wait(500);
  const info = await page.evaluate(() => {
    const t=[...document.querySelectorAll('*')].find(n=>n.children.length===0&&n.textContent.trim()==='Prototipo de tarjetas Kanban');
    let card=t; while(card&&card.getBoundingClientRect().height<50) card=card.parentElement;
    card.setAttribute('data-capture-card','1');
    const r=card.getBoundingClientRect();
    const h=[...document.querySelectorAll('*')].find(n=>n.children.length===0&&n.textContent.trim()==='En revisión');
    let list=h; while(list&&list.getBoundingClientRect().height<100) list=list.parentElement;
    const L=list.getBoundingClientRect();
    return {card:[r.x,r.y,r.width,r.height], rev:[L.x,L.y,L.width,L.height]};
  });
  console.log('board', JSON.stringify(sc), JSON.stringify(info));
  await snap('n-board');
  await page.evaluate(() => { document.querySelector('[data-capture-card]').style.visibility = 'hidden'; });
  await snap('n-board-nocard');
  await go('/app/projects/p1?tab=gantt', PORT);
  await snap('p-gantt');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
