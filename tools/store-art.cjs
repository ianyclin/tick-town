// 商店圖：Google Play 主視覺（1024×500）與手機截圖（iPhone 6.9 吋 1320×2868、Android 手機 1080×1920），五種語言。
// 用法：先開本機伺服器（python3 -m http.server 8124），再 node tools/store-art.cjs [語言,…]（預設全部）
// 輸出 store/graphic/feature-<語言>.png、store/screenshots/<裝置>/<語言>-<n>.jpg。
// 截圖用遊戲本身（Playwright），存檔先放好一點進度（小鎮長大、星圖有亮）讓畫面不空。
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), URL = process.env.TT_URL || 'http://localhost:8124/index.html';
const L = JSON.parse(fs.readFileSync(path.join(ROOT, 'store/listing.json'), 'utf8'));
const langs = (process.argv[2] || 'zh-Hant,en,ja,ko,es').split(',');
const SAVE = lang => JSON.stringify({ set: { lang, sound: false, music: false, level: 2 }, hinted: true, tut: true, free: 7 * 60 + 20, best: { days: 9, reads: 4, matches: 2 }, town: { lit: [], seen: 8 },
  pet: { kind: 'squirrel', fed: 120, acorn: 14, wear: { head: 'bow', face: '', neck: '' } }, daily: { badges: 3, streak: 2 },
  facts: Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`r:${i % 12 + 1}:${(i * 5) % 60}`, { n: 3, w: 0, err: 0.05, t: 2000 }])) });
(async () => {
  const b = await chromium.launch();
  for (const lang of langs) {
    const g = L[lang].graphic;
    // 主視覺：左邊標題、右邊遊戲畫面
    { const p = await b.newPage({ viewport: { width: 1024, height: 500 } });
      const shot = await (async () => { const q = await b.newPage({ viewport: { width: 390, height: 760 }, deviceScaleFactor: 2 }); await q.addInitScript(`localStorage.setItem('tick-town-v1', ${JSON.stringify(SAVE(lang))});`); await q.goto(URL); await q.waitForTimeout(2300); const buf = await q.screenshot(); await q.close(); return buf.toString('base64'); })();
      const font = lang === 'ja' ? 'zenmaru-900' : 'chiron-900';
      await p.setContent(`<html><head><style>@font-face{font-family:T;src:url(data:font/woff2;base64,${fs.readFileSync(path.join(ROOT, 'assets/fonts', font + '.woff2')).toString('base64')})}
        body{margin:0;width:1024px;height:500px;overflow:hidden;background:linear-gradient(160deg,#a6dbff,#dcefff 50%,#ffe6ee);font-family:T,sans-serif;position:relative;color:#5b4034}
        .l{position:absolute;left:56px;top:60px;width:560px}.i{width:128px;height:128px;border-radius:28px;box-shadow:0 10px 22px rgba(110,70,60,.25)}
        h1{margin:18px 0 8px;font-size:66px;color:#fff;text-shadow:0 4px 0 #e58aa2,0 8px 0 rgba(150,70,95,.3),0 10px 18px rgba(120,60,80,.3);letter-spacing:2px;line-height:1.1}
        p{margin:0;font-size:36px;line-height:1.3;color:#5b4034}.badge{display:inline-block;margin-top:22px;background:linear-gradient(#fffdf9,#fff2e2);border-radius:999px;padding:9px 22px;font-size:22px;color:#c77a10;box-shadow:0 6px 12px rgba(110,70,60,.2),inset 0 -4px 6px rgba(200,145,105,.2),inset 0 2px 3px #fff}
        .ph{position:absolute;right:56px;top:34px;width:230px;height:449px;border-radius:30px;border:8px solid #fffaf2;overflow:hidden;background:#fffaf2;box-shadow:0 14px 30px rgba(110,70,60,.3)}.ph img{width:100%}
        .gr{position:absolute;left:0;right:0;bottom:-60px;height:140px;background:linear-gradient(#b4e89e,#8fd58a);border-radius:50% 50% 0 0}</style></head>
        <body><div class="gr"></div><div class="l"><img class="i" src="${URL.replace('index.html', '')}assets/icons/icon-512.png"><h1>${g.title}</h1><p>${g.tagline}</p><span class="badge">${g.badge}</span></div><div class="ph"><img src="data:image/png;base64,${shot}"></div></body></html>`);
      await p.waitForTimeout(800); fs.mkdirSync(path.join(ROOT, 'store/graphic'), { recursive: true }); await p.screenshot({ path: path.join(ROOT, `store/graphic/feature-${lang}.png`) }); await p.close(); }
    // 截圖（七張：主選單、小鎮的一天、幾點了、配對、誰先誰後、兩個人一起（快問快答）、寵物；搜尋結果只顯示前三張）。尺寸是 App Store Connect 現在收的：
    // iPhone（動態島）1206×2622、iPad 13 吋 2064×2752（專案支援 iPad 就必填）；Google 手機 1080×2160（長短邊不超過 2:1）
    for (const [dev, vw, vh, sc] of [['apple-iphone-6.3', 402, 874, 3], ['apple-ipad-13', 1032, 1376, 2], ['google-phone', 360, 720, 3]]) {
      const dir = path.join(ROOT, 'store/screenshots', dev); fs.mkdirSync(dir, { recursive: true });
      const p = await b.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: sc });
      await p.addInitScript(`localStorage.setItem('tick-town-v1', ${JSON.stringify(SAVE(lang))});`);
      await p.goto(URL); await p.waitForTimeout(2300);
      const snap = async n => p.screenshot({ path: path.join(dir, `${lang}-${n}.jpg`), type: 'jpeg', quality: 86 });
      await snap(1);
      await p.click('[data-mode=day]'); await p.waitForTimeout(400); await snap(2); await p.evaluate(() => document.querySelector('#s-day [data-home]').click()); await p.waitForTimeout(300);
      await p.click('[data-mode=read]'); await p.waitForTimeout(400); await snap(3); await p.evaluate(() => document.querySelector('#s-read [data-home]').click()); await p.waitForTimeout(300);
      await p.click('[data-mode=match]'); await p.waitForTimeout(500); { const i = await p.evaluate(() => { const c = window.__tt.Match.s().cards; return c.findIndex((x, k) => k > 0 && x.i === c[0].i); }); await p.click('#mgrid .mcard[data-i="0"]'); await p.click(`#mgrid .mcard[data-i="${i}"]`); await p.waitForTimeout(900); } await snap(4); await p.evaluate(() => document.querySelector('#s-match [data-home]').click()); await p.waitForTimeout(300);   // 配對先配好一對，畫面上看得到牌面
      await p.click('[data-mode=order]'); await p.waitForTimeout(400); await p.evaluate(() => { const q = window.__tt.Order.s().q; window.__tt.Order.tap(q.cards.findIndex(c => c.t === q.order[0])); }); await p.waitForTimeout(500); await snap(5); await p.evaluate(() => document.querySelector('#s-order [data-home]').click()); await p.waitForTimeout(300);   // 誰先誰後先點對第一張，看得到「1」
      await p.click('[data-mode=versus]'); await p.click('[data-game=quick]'); await p.click('[data-opp=cpu]'); await p.click('#vs-start'); await p.waitForTimeout(1200); await snap(6); await p.evaluate(() => document.querySelector('#s-versus [data-home]').click()); await p.waitForTimeout(300);   // 兩個人一起：快問快答跟機器人
      await p.click('#go-pet'); await p.waitForTimeout(600); await snap(7);
      await p.close();
    }
    console.log(lang, 'done');
  }
  await b.close();
})();
