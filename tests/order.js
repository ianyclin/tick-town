// 誰先誰後（4 張卡從早排到晚）與主選單的「現在」鈕
const { chromium } = require('playwright');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const SHOT = process.argv[2];
const URL = process.env.TT_URL || 'http://localhost:8124/index.html';
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  // 出題：等級 1、2 都在同一個半天；等級 2 常有「7:50 和 8:10」；等級 3 跨上下午、指針鐘下面寫時段、數字用 24 小時制
  { const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.addInitScript(`localStorage.setItem('tick-town-v1', JSON.stringify({ set: { lang: 'zh-Hant', sound: false, music: false, level: 1 }, hinted: true, tut: true }))`);
    await p.goto(URL); await p.waitForTimeout(400);
    for (const L of [1, 2, 3]) {
      const r = await p.evaluate(L => { const T = window.__tt, D = T.DB(); D.set.level = L; let same = 0, trap = 0, cross = 0, dist = 0, step = 0, n = 200;
        for (let i = 0; i < n; i++) { T.Order.start(); const ts = T.Order.s().q.cards.map(c => c.t).sort((a, b) => a - b);
          if (ts.every(t => t < 12 * 60) || ts.every(t => t >= 13 * 60)) same++;
          if (new Set(ts).size === 4) dist++;
          if (ts.every(t => t % (L === 1 ? 30 : 5) === 0)) step++;
          if (ts.some((t, j) => j && ts[j - 1] % 60 >= 50 && Math.floor(t / 60) === Math.floor(ts[j - 1] / 60) + 1 && t % 60 <= 10)) trap++;
          if (ts[0] < 12 * 60 && ts[3] >= 12 * 60) cross++; }
        return { same, trap, cross, dist, step, n }; }, L);
      ok(r.dist === r.n && r.step === r.n, `等級 ${L}：4 個時刻都不一樣，${L === 1 ? '整點半點' : '5 分一格'}`);
      if (L < 3) ok(r.same === r.n, `等級 ${L}：都在同一個半天（鐘面看不出上下午）`);
      if (L === 2) ok(r.trap > r.n * 0.4, `等級 2：常有「7:50 和 8:10」那一對（${r.trap}/${r.n}）`);
      if (L === 3) ok(r.cross > r.n * 0.5, `等級 3：跨上下午（${r.cross}/${r.n}）`);
    }
    ok(p.errs.length === 0, `出題無錯誤 ${p.errs.join(' | ')}`); await p.close(); }

  for (const [lang, level, w, h] of [['zh-Hant', 2, 390, 844], ['en', 1, 320, 568], ['ja', 3, 360, 640], ['ko', 2, 375, 667], ['es', 3, 320, 568]]) {
    const tag = `${w}x${h} ${lang} 等級${level}`;
    const p = await (await b.newContext({ viewport: { width: w, height: h }, hasTouch: true })).newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.addInitScript(`if (!sessionStorage.x) { sessionStorage.x = 1; localStorage.setItem('tick-town-v1', JSON.stringify({ set: { lang: '${lang}', sound: false, music: false, level: ${level} }, hinted: true, tut: true })); }`);
    await p.goto(URL); await p.waitForTimeout(400);
    // 主選單 5 個鈕都放得下
    ok(await p.evaluate(() => { const m = [...document.querySelectorAll('#modes .mode')]; return m.length === 5 && m.every(e => { const r = e.getBoundingClientRect(); return r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && r.height >= 44 && [...e.querySelectorAll('span')].every(s => s.scrollWidth <= s.clientWidth + 1); }); }), `${tag} 主選單 5 個鈕放得下`);
    ok(await p.evaluate(() => !document.querySelector('[data-mode=shop]') && !!document.querySelector('[data-mode=order]')), `${tag} 修鐘店拿掉了，第四個是誰先誰後`);
    // 現在鈕
    ok(await p.evaluate(() => { const r = document.querySelector('#go-now').getBoundingClientRect(); return r.width >= 44 && r.height >= 44 && r.right <= innerWidth; }), `${tag} 「現在」鈕 ≥ 44px`);
    await p.click('#go-now'); await p.waitForTimeout(100);
    const [ct, nowM] = await p.evaluate(() => { const d = new Date(); return [window.__tt.clock.get().tot, d.getHours() * 60 + d.getMinutes()]; });
    ok(Math.abs(ct - nowM) <= 3 || Math.abs(ct - nowM) >= 1437, `${tag} 按「現在」鐘跳到現在（${ct} vs ${nowM}）`);
    // 誰先誰後
    await p.click('[data-mode=order]'); await p.waitForTimeout(300);
    ok(await p.isVisible('#s-order'), `${tag} 進入誰先誰後`);
    const inView = sel => p.evaluate(sel => [...document.querySelectorAll(sel)].every(e => { const r = e.getBoundingClientRect(); return r.height >= 44 && r.top >= -1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1; }), sel);
    ok((await p.$$('#ogrid .ocard')).length === 4 && await inView('#ogrid .ocard'), `${tag} 4 張卡都在畫面內`);
    ok(await p.evaluate(() => document.querySelectorAll('#ogrid .ocard svg').length >= 2), `${tag} 至少兩張是指針鐘`);
    ok(await p.evaluate(() => { const T = window.__tt, c = {}; for (let i = 0; i < 100; i++) { T.Order.start(); T.Order.s().q.cards.forEach(x => c[x.r] = Math.max(c[x.r] || 0, T.Order.s().q.cards.filter(y => y.r === x.r).length)); } T.Order.start(); return Object.values(c).every(n => n <= 2); }), `${tag} 同一種樣子（指針、數字、文字）最多兩張`);
    if (level === 3) ok(await p.evaluate(() => [...document.querySelectorAll('#ogrid .ocard')].filter(c => c.querySelector('svg')).every(c => c.querySelector('.oper') && c.querySelector('.oper').textContent.length > 0)), `${tag} 等級 3 的指針鐘下面寫時段`);
    ok(await p.evaluate(() => [...document.querySelectorAll('#ogrid .ocard .wd, #ogrid .ocard .dg')].every(e => e.scrollWidth <= e.parentElement.clientWidth + 1)), `${tag} 卡上的字沒有跑出卡片`);
    if (SHOT) { await p.waitForTimeout(2000); await p.screenshot({ path: `${SHOT}/order-${lang}.png` }); }
    const cards = () => p.evaluate(() => window.__tt.Order.s().q.cards.map(c => c.t));
    let ts = await cards(), sorted = ts.slice().sort((a, b) => a - b);
    // 點錯：說那張是幾點、不會變綠；同一步錯兩次，最早那張發亮
    const late = ts.indexOf(sorted[3]); await p.click(`#ogrid .ocard[data-i="${late}"]`); await p.waitForTimeout(150);
    ok(await p.isVisible('#order-hint') && !(await p.getAttribute(`#ogrid .ocard[data-i="${late}"]`, 'class')).includes('done'), `${tag} 點錯：「${await p.textContent('#order-hint')}」`);
    ok(await p.evaluate(() => { const r = document.querySelector('#order-hint').getBoundingClientRect(); return r.bottom <= innerHeight + 1; }), `${tag} 提示在畫面內`);
    await p.click(`#ogrid .ocard[data-i="${late}"]`); await p.waitForTimeout(150);
    ok((await p.getAttribute(`#ogrid .ocard[data-i="${ts.indexOf(sorted[0])}"]`, 'class')).includes('glow'), `${tag} 錯兩次：最早那張發亮`);
    if (SHOT && lang === 'zh-Hant') await p.screenshot({ path: `${SHOT}/order-miss.png` });
    for (let k = 0; k < 4; k++) { await p.click(`#ogrid .ocard[data-i="${ts.indexOf(sorted[k])}"]`); await p.waitForTimeout(100); }
    ok(await p.evaluate(() => [...document.querySelectorAll('#ogrid .ocard.done .onum')].map(e => e.textContent).sort().join('')) === '1234', `${tag} 照順序點完：1、2、3、4`);
    await p.waitForTimeout(1400);
    // 剩下 4 組照順序點（一次就對）
    for (let r = 1; r < 5; r++) { ts = await cards(); sorted = ts.slice().sort((a, b) => a - b); for (const t of sorted) { await p.click(`#ogrid .ocard[data-i="${ts.indexOf(t)}"]`); await p.waitForTimeout(60); } await p.waitForTimeout(1350); }
    ok(await p.isVisible('#o-odone'), `${tag} 一輪 5 組：「${await p.textContent('#odone-h')}」`);
    const d = await p.evaluate(() => window.__tt.DB()); ok(d.best.orders === 1 && Object.keys(d.facts).some(k => k.startsWith('r:')), `${tag} 指針鐘一次點對記進讀鐘紀錄、orders=1`);
    ok(d.pet.acorn >= 5, `${tag} 每組橡果 +1（${d.pet.acorn}）`);
    await p.click('#odone-home'); await p.waitForTimeout(400); ok(await p.isVisible('#s-menu'), `${tag} 回主選單`);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${tag} 不橫捲`);
    ok(p.errs.length === 0, `${tag} 無錯誤 ${p.errs.join(' | ')}`); await p.close();
  }
  // 舊存檔：今天的任務有修鐘店（已經拿掉）→ 重抽，不會壞；舊的 shops 紀錄照樣算小鎮
  { const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.addInitScript(() => { const d = new Date(), t = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; localStorage.setItem('tick-town-v1', JSON.stringify({ set: { lang: 'zh-Hant', sound: false, music: false }, hinted: true, tut: true, best: { shops: 3 }, daily: { date: t, tasks: [{ id: 'shop', n: 6, p: 2, done: false }, { id: 'read', n: 8, p: 0, done: false }, { id: 'day', n: 1, p: 0, done: false }] } })); });
    await p.goto(URL); await p.waitForTimeout(400);
    const d = await p.evaluate(() => window.__tt.DB()); ok(d.daily.tasks.length === 3 && !d.daily.tasks.some(q => q.id === 'shop'), `舊存檔的修鐘店任務換掉了（${d.daily.tasks.map(q => q.id).join(' ')}）`);
    ok(await p.evaluate(() => window.__tt.townPts()) === 3, '舊的修鐘店紀錄照樣算小鎮長大');
    ok(p.errs.length === 0, `舊存檔無錯誤 ${p.errs.join(' | ')}`); await p.close(); }
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS'); process.exit(fails ? 1 : 0);
})();
