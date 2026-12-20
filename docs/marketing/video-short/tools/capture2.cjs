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

  // ---- seed board chat (demo mode keeps it in localStorage)
  await go('/app', PORT);
  await page.evaluate(() => localStorage.removeItem('quinlist_board_messages'));
  const say = async (user, parts) => {
    await page.evaluate((u) => localStorage.setItem('quinlist_user', u), user);
    await go('/app/board/b1?view=messages', PORT);
    const box = await page.$('[contenteditable="true"], textarea');
    await box.click();
    for (const p of parts) {
      if (p.startsWith('@')) {
        await page.keyboard.type(p, { delay: 30 });
        await wait(500);
        await page.keyboard.press('Enter');
        await wait(200);
      } else {
        await page.keyboard.type(p, { delay: 10 });
      }
    }
    await page.keyboard.press('Enter');
    await wait(600);
  };
  await say('u2', ['@Alul', 'subí las tarjetas nuevas al tablero, ¿las revisas?']);
  await say('u1', ['¡Perfecto! Ya las paso a En revisión.']);
  await say('u3', ['Yo tomo las pruebas de usabilidad esta semana.']);
  await say('u1', ['@Marí', 'listo, te asigné la tarjeta.']);
  await page.evaluate(() => localStorage.setItem('quinlist_user', 'u1'));
  await go('/app/board/b1?view=messages', PORT);
  await snap('p-chat');

  // ---- desktop: board + card plate, gantt
  await go('/app/board/b1', DESK);
  await snap('d-board');
  const box = await page.evaluate(() => {
    const el = [...document.querySelectorAll('*')].find((n) => n.children.length === 0 && n.textContent.trim() === 'Prototipo de tarjetas Kanban');
    let card = el;
    while (card && card.getBoundingClientRect().height < 50) card = card.parentElement;
    card.setAttribute('data-capture-card', '1');
    const r = card.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  });
  console.log('card', JSON.stringify(box));
  await page.evaluate(() => { document.querySelector('[data-capture-card]').style.visibility = 'hidden'; });
  await snap('d-board-nocard');
  await go('/app/projects/p1?tab=gantt', DESK);
  await snap('d-gantt');

  // ---- portrait project pages
  for (const tab of ['finance', 'team', 'activity', 'documents', 'risks', 'dashboard']) {
    await go(`/app/projects/p1?tab=${tab}`, PORT);
    await snap(`p-${tab}`);
  }

  // ---- document editor with real content typed through the editor
  await go('/app/projects/p1?tab=documents', PORT);
  const btns = await page.$$('button');
  for (const b of btns) {
    const t = await page.evaluate((n) => n.textContent.trim(), b);
    if (t.startsWith('Alcance del proyecto')) { await b.click({ count: 2 }); break; }
  }
  await wait(1200);
  await page.evaluate(() => {
    const ed = [...document.querySelectorAll('[contenteditable="true"]')].pop();
    ed.focus();
    document.execCommand('selectAll');
    document.execCommand('insertHTML', false,
      '<h2>Alcance del proyecto</h2>' +
      '<p>Documento de alcance firmado por el cliente el <b>10 de enero de 2026</b>.</p>' +
      '<h3>Entregables</h3>' +
      '<ul><li>Auditoría UX de la app actual</li><li>Sistema de diseño v2</li><li>Prototipos de navegación</li><li>Pruebas de usabilidad con usuarios</li></ul>' +
      '<h3>Fuera de alcance</h3>' +
      '<p>Desarrollo del backend y migración de datos.</p>');
    ed.blur();
  });
  await wait(500);
  await snap('p-doc-editor');

  const coords = await page.evaluate(() => {
    const r = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; };
    const ed = [...document.querySelectorAll('[contenteditable="true"]')].pop().getBoundingClientRect();
    return { editor: [ed.x, ed.y, ed.width, ed.height] };
  });
  console.log('coords', JSON.stringify(coords));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
