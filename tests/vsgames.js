// 兩個人一起的另外兩個遊戲：快問快答（看鐘選答案）、記憶翻牌（輪流翻）；還有「還要等多久」的題
const { chromium } = require('playwright');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const SHOT = process.argv[2];
const URL = process.env.TT_URL || 'http://localhost:8124/index.html';
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const [lang, level, w, h] of [['zh-Hant', 2, 390, 844], ['en', 3, 320, 568], ['ja', 1, 360, 640], ['ko', 2, 375, 667], ['es', 3, 320, 568]]) {
    const tag = `${w}x${h} ${lang}`;
    const p = await (await b.newContext({ viewport: { width: w, height: h }, hasTouch: true })).newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(`if (!sessionStorage.x) { sessionStorage.x = 1; localStorage.setItem('tick-town-v1', JSON.stringify({ tut: true, hinted: true, set: { lang: '${lang}', sound: false, music: false, level: ${level} } })); }`);
    await p.goto(URL); await p.waitForTimeout(400);
    const inView = sel => p.evaluate(sel => { const es = [...document.querySelectorAll(sel)]; return es.length > 0 && es.every(e => { const r = e.getBoundingClientRect(); return r.height >= 44 && r.top >= -1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1; }); }, sel);
    // 選遊戲的卡
    await p.click('[data-mode=versus]'); await p.waitForTimeout(150);
    ok(await inView('#vs-game button') && await p.evaluate(() => [...document.querySelectorAll('#vs-game button')].every(e => e.scrollWidth <= e.clientWidth + 1)), `${tag} 三個遊戲鈕放得下`);
    await p.click('[data-game=quick]'); const rq = await p.textContent('#vs-rule');
    await p.click('[data-game=mem]'); const rm = await p.textContent('#vs-rule'); await p.click('[data-game=set]'); const rs = await p.textContent('#vs-rule');
    ok(rq && rm && rs && rq !== rm && rm !== rs, `${tag} 規則跟著遊戲換`);
    ok(await p.evaluate(() => { const c = document.querySelector('#o-vs .card'); return c.scrollHeight <= c.clientHeight + 1 || c.getBoundingClientRect().bottom <= innerHeight; }), `${tag} 選遊戲的卡不用捲或在畫面內`);
    // 快問快答（機器人）
    await p.click('[data-game=quick]'); await p.click('[data-opp=cpu]'); await p.click('#vs-start'); await p.waitForTimeout(400);
    ok(await inView('#v-optsA .opt') && await p.isHidden('#v-optsB'), `${tag} 快問快答：下面三張答案卡在畫面內，機器人那邊沒有`);
    ok(await p.evaluate(() => (document.querySelector('#clockA').getBoundingClientRect().bottom <= document.querySelector('#v-optsA').getBoundingClientRect().top + 1)), `${tag} 鐘沒有蓋到答案卡`);
    if (SHOT) { await p.waitForTimeout(2000); await p.screenshot({ path: `${SHOT}/vs-quick-${lang}.png` }); }
    await p.click('#v-optsA .opt:not([data-t=ok])'); await p.waitForTimeout(100);
    ok(await p.evaluate(() => document.querySelector('#v-optsA').classList.contains('lock')), `${tag} 點錯：停一下`);
    await p.click('#v-optsA .opt[data-t=ok]', { force: true }); await p.waitForTimeout(100);
    let st = await p.evaluate(() => window.__tt.Versus.s().score); ok(st.A === 0, `${tag} 停住時點對不算`);
    await p.waitForTimeout(1100); await p.click('#v-optsA .opt[data-t=ok]'); await p.waitForTimeout(150);
    st = await p.evaluate(() => window.__tt.Versus.s().score); ok(st.A === 1, `${tag} 停完點對得分`);
    ok(await p.evaluate(() => Object.keys(window.__tt.DB().facts).some(k => k.startsWith('r:'))), `${tag} 小隊長的答案記進讀鐘紀錄`);
    await p.click('#s-versus [data-home]'); await p.waitForTimeout(200);
    // 快問快答（兩個人）：上半旋轉、也有答案卡
    await p.click('[data-mode=versus]'); await p.click('[data-game=quick]'); await p.click('[data-opp=human]'); await p.click('#vs-start'); await p.waitForTimeout(300);
    ok(await inView('#v-optsB .opt') && await inView('#v-optsA .opt'), `${tag} 兩個人：兩邊都有答案卡`);
    await p.click('#v-optsB .opt[data-t=ok]'); await p.waitForTimeout(150); ok((await p.evaluate(() => window.__tt.Versus.s().score)).B === 1, `${tag} 上面的人點對得分`);
    if (SHOT) await p.screenshot({ path: `${SHOT}/vs-quick2-${lang}.png` });
    await p.click('#s-versus [data-home]'); await p.waitForTimeout(200);
    // 記憶翻牌（機器人）
    await p.click('[data-mode=versus]'); await p.click('[data-game=mem]'); await p.click('[data-opp=cpu]'); await p.click('#vs-start'); await p.waitForTimeout(300);
    ok(await p.isVisible('#s-vmem') && await inView('#vmgrid .mcard'), `${tag} 記憶翻牌：牌都在畫面內`);
    if (SHOT) await p.screenshot({ path: `${SHOT}/vs-mem-${lang}.png` });
    let cpuTurn = false;
    for (let guard = 0; guard < 300; guard++) {
      const m = await p.evaluate(() => { const M = window.__tt.Versus.m(); return M && { turn: M.turn, lock: M.lock, cards: M.cards.map(c => [c.i, c.done]) }; });
      if (!m || await p.isVisible('#o-vdone')) break; if (m.turn === 'B') cpuTurn = true;
      if (m.turn !== 'A' || m.lock) { await p.waitForTimeout(250); continue; }
      const left = m.cards.map((c, i) => [c, i]).filter(x => !x[0][1]); if (left.length < 2) { await p.waitForTimeout(250); continue; }
      // 第一次故意翻錯一對，讓機器人有機會
      const a = left[0], pair = left.find(x => x[1] !== a[1] && x[0][0] === a[0][0]), other = left.find(x => x[1] !== a[1] && x[0][0] !== a[0][0]);
      const bI = !cpuTurn && other ? other[1] : pair[1];
      await p.click(`#vmgrid .mcard[data-i="${a[1]}"]`); await p.click(`#vmgrid .mcard[data-i="${bI}"]`); await p.waitForTimeout(150);
    }
    await p.waitForTimeout(1300);
    ok(cpuTurn, `${tag} 翻錯換機器人`);
    ok(await p.isVisible('#o-vdone'), `${tag} 翻完：「${await p.textContent('#vdone-h')}」`);
    await p.click('#vdone-home'); await p.waitForTimeout(200);
    // 記憶翻牌（兩個人）：輪到誰誰亮
    await p.click('[data-mode=versus]'); await p.click('[data-game=mem]'); await p.click('[data-opp=human]'); await p.click('#vs-start'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => document.querySelector('#vm-pA').classList.contains('on') !== document.querySelector('#vm-pB').classList.contains('on')), `${tag} 兩個人：亮的是輪到的人`);
    await p.click('#s-vmem [data-home]'); await p.waitForTimeout(200); ok(await p.isVisible('#s-menu'), `${tag} 回主選單`);
    // 還要等多久（三年級）
    if (level === 3) {
      await p.evaluate(() => window.__tt.Read.only('wait')); await p.click('[data-mode=read]'); await p.waitForTimeout(400);
      const q = await p.evaluate(() => window.__tt.Read.q()); ok(q.kind === 'dur' && q.wait, `${tag} 還要等多久：${await p.textContent('#read-say')}`);
      if (SHOT) await p.screenshot({ path: `${SHOT}/read-wait-${lang}.png` });
      await p.evaluate(() => window.__tt.Read.only(null)); await p.click('#s-read [data-home]'); await p.waitForTimeout(200);
    }
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${tag} 不橫捲`);
    ok(errs.length === 0, `${tag} 無錯誤 ${errs.join(' | ')}`); await p.context().close();
  }
  await b.close(); console.log(fails ? `\n${fails} FAILED` : '\nALL PASS'); process.exit(fails ? 1 : 0);
})();
