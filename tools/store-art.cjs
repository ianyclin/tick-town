// 商店圖：Google Play 主視覺（1024×500）與截圖（iPhone 1206×2622、iPad 13 吋、Android 手機 1080×2160），五種語言。說明字的字型在 store/fonts/（tools/make-caption-fonts.py）。
// 用法：先開本機伺服器（python3 -m http.server 8124），再 node tools/store-art.cjs [語言,…]（預設全部）
// 輸出 store/graphic/feature-<語言>.png、store/screenshots/<裝置>/<語言>-<n>.jpg。
// 截圖用遊戲本身（Playwright），存檔先放好一點進度（小鎮長大、星圖有亮）讓畫面不空。
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), URL = process.env.TT_URL || 'http://localhost:8124/index.html';
const L = JSON.parse(fs.readFileSync(path.join(ROOT, 'store/listing.json'), 'utf8'));
const langs = (process.argv[2] || 'zh-Hant,en,ja,ko,es').split(',');
const SAVE = (lang, sound = false) => JSON.stringify({ set: { lang, sound, music: sound, chime: sound, level: 2 }, hinted: true, tut: true, free: 7 * 60 + 20, best: { days: 9, reads: 4, matches: 2 }, town: { lit: [], seen: 8 },
  pet: { kind: 'squirrel', fed: 120, acorn: sound ? 80 : 14, wear: { head: 'bow', face: '', neck: '' } }, daily: { badges: 3, streak: 2 },
  facts: Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`r:${i % 12 + 1}:${(i * 5) % 60}`, { n: 3, w: 0, err: 0.05, t: 2000 }]).concat([['r:7:50', { n: 3, w: 2, err: 0.6, t: 4000 }], ['r:2:55', { n: 2, w: 1, err: 0.4, t: 4000 }], ['r:9:45', { n: 2, w: 1, err: 0.3, t: 3000 }]])) });
// iPhone Duo 照九九：外螢幕 466×678、內螢幕 669×951（×3 = App Store Connect 要的 1398×2034、2007×2853）
const DEVICES = [['apple-iphone-6.3', 402, 874, 3], ['apple-ipad-13', 1032, 1376, 2], ['apple-duo-outer', 466, 678, 3], ['apple-duo-inner', 669, 951, 3], ['google-phone', 360, 720, 3]]
  .filter(d => !process.env.TT_DEVS || process.env.TT_DEVS.split(',').includes(d[0]));
const SHOTS = ['day', 'read', 'order', 'versus', 'match', 'menu', 'map', 'pet'];   // 前三張最重要：撥鐘（故事）、錯哪裡練哪裡、新玩法
const SHOT_H = 0.78;   // 遊戲畫面佔整張的高度（同九九）
const TMP = process.env.TT_RAW || fs.mkdtempSync(path.join(require('os').tmpdir(), 'tt-shots-'));
const wait = ms => new Promise(r => setTimeout(r, ms));
const home = async p => { await p.evaluate(() => { const s = [...document.querySelectorAll('.screen')].find(e => !e.hidden && e.id !== 's-menu'); const h = s && s.querySelector('[data-home]'); if (h) h.click(); document.querySelectorAll('.overlay').forEach(o => o.hidden = true); }); await wait(350); };
const SHOTFN = {
  day: async p => { await p.click('[data-mode=day]'); await wait(700); },
  // 幾點了：要三張卡（熟的題會換成打數字），點一張錯的，讓提示出來
  read: async p => {
    await p.click('[data-mode=read]'); await wait(400);
    for (let k = 0; k < 12 && await p.isHidden('#read-opts'); k++) await p.evaluate(() => { const T = window.__tt, q = T.Read.q(); delete T.DB().facts[`r:${q.h}:${q.m}`]; T.Read.start(); });
    const bad = await p.$('#read-opts .opt[data-t=hourLate]') || await p.$('#read-opts .opt:not([data-t=ok])'); if (bad) await bad.click(); await wait(900);
  },
  order: async p => { await p.click('[data-mode=order]'); await wait(400); await p.evaluate(() => { const q = window.__tt.Order.s().q; window.__tt.Order.tap(q.cards.findIndex(c => c.t === q.order[0])); }); await wait(500); },
  versus: async p => { await p.click('[data-mode=versus]'); await p.click('[data-game=quick]'); await p.click('[data-opp=cpu]'); await p.click('#vs-start'); await wait(1200); },
  match: async p => { await p.click('[data-mode=match]'); await wait(500); const i = await p.evaluate(() => { const c = window.__tt.Match.s().cards; return c.findIndex((x, k) => k > 0 && x.i === c[0].i); }); await p.click('#mgrid .mcard[data-i="0"]'); await p.click(`#mgrid .mcard[data-i="${i}"]`); await wait(900); },
  // 主選單：鐘撥到傍晚，小鎮的天空變橘
  menu: async p => { await p.evaluate(() => { const c = window.__tt.clock; c.set(17, 40); c.onChange(c.get().tot, true); }); await wait(900); },
  map: async p => { await p.click('#go-map'); await wait(800); },
  pet: async p => { await p.click('#go-pet'); await wait(800); },
};
const capFont = n => 'data:font/woff2;base64,' + fs.readFileSync(path.join(ROOT, 'store/fonts', n + '.woff2')).toString('base64');   // 用 data: 內嵌（setContent 的頁面是 about:blank）
// 說明：天空漸層底，上面白色大字（粉紅陰影，同主視覺）＋咖啡色小字，遊戲畫面縮小、上方圓角、奶油色框放在下面
async function caption(b, w, h, sc, lang, name, raw, out) {
  const [t1, t2] = L[lang].shots[name];
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: sc });
  const fam = lang === 'ja' ? "'CapJa'" : "'Cap'", big = Math.min(w * 0.082, 64);
  await p.setContent(`<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><style>
    @font-face{font-family:'Cap';font-weight:900;src:url(${capFont('cap-chiron-900')}) format('woff2')}
    @font-face{font-family:'Cap';font-weight:700;src:url(${capFont('cap-chiron-700')}) format('woff2')}
    @font-face{font-family:'CapJa';font-weight:900;src:url(${capFont('cap-zenmaru-900')}) format('woff2')}
    @font-face{font-family:'CapJa';font-weight:700;src:url(${capFont('cap-zenmaru-700')}) format('woff2')}
    html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden}
    body{background:linear-gradient(170deg,#9fd6ff 0%,#cfe9ff 45%,#ffe3ec 100%);font-family:${fam},system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;position:relative}
    .cap{flex:1;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:0 ${Math.round(w * 0.06)}px;box-sizing:border-box;width:100%;position:relative}
    h1{margin:0;font-size:${big}px;line-height:1.2;font-weight:900;color:#5b3a2e;text-shadow:0 2px 0 #fff,0 0 14px rgba(255,255,255,.8);text-wrap:balance;word-break:${lang === 'ja' ? 'auto-phrase' : 'keep-all'};overflow-wrap:anywhere}
    p{margin:${Math.round(big * 0.32)}px 0 0;font-size:${Math.round(big * 0.54)}px;line-height:1.3;font-weight:700;color:#b8506f;text-wrap:balance;word-break:${lang === 'ja' ? 'auto-phrase' : 'keep-all'};overflow-wrap:anywhere}
    .shot{height:${Math.round(h * SHOT_H)}px;border-radius:${Math.round(w * 0.06)}px ${Math.round(w * 0.06)}px 0 0;border:${Math.max(4, Math.round(w * 0.016))}px solid #fffaf2;border-bottom:0;box-shadow:0 -8px 30px rgba(110,70,60,.22);display:block;position:relative}
  </style></head><body>
    <div class="cap"><h1>${t1}</h1><p>${t2}</p></div>
    <img class="shot" src="data:image/png;base64,${fs.readFileSync(raw).toString('base64')}">
  </body></html>`);
  await p.evaluate(() => document.fonts.ready); await wait(150);
  await p.evaluate(() => {   // 大字、小字最多兩行：放不下就縮
    const lh = e => parseFloat(getComputedStyle(e).lineHeight);
    for (const e of document.querySelectorAll('h1,p')) for (let i = 0; i < 30 && (e.offsetHeight > lh(e) * 2.1 || e.scrollWidth > e.clientWidth + 1); i++) e.style.fontSize = parseFloat(getComputedStyle(e).fontSize) * 0.95 + 'px';
  });
  await p.screenshot({ path: out, type: 'jpeg', quality: 88 }); await p.close();
}
module.exports = { SAVE, URL, L };
if (require.main === module) (async () => {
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
    // 截圖（八張，照九九流星隊：上面一大一小兩行說明（listing.json 的 shots），遊戲畫面縮小放在下面；搜尋結果只顯示前三張）。尺寸是 App Store Connect 現在收的：
    // iPhone（動態島）1206×2622、iPad 13 吋 2064×2752（專案支援 iPad 就必填）；Google 手機 1080×2160（長短邊不超過 2:1）
    for (const [dev, vw, vh, sc] of DEVICES) {
      const dir = path.join(ROOT, 'store/screenshots', dev); fs.mkdirSync(dir, { recursive: true });
      const p = await b.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: sc });
      await p.addInitScript(`localStorage.setItem('tick-town-v1', ${JSON.stringify(SAVE(lang))});`);
      await p.goto(URL); await p.waitForTimeout(2300);
      for (const [i, name] of SHOTS.entries()) {
        const raw = path.join(TMP, `${dev}-${lang}-${name}.png`);
        await SHOTFN[name](p); await p.screenshot({ path: raw });
        await home(p);
        await caption(b, vw, vh, sc, lang, name, raw, path.join(dir, `${lang}-${i + 1}.jpg`));
      }
      await p.close();
    }
    console.log(lang, 'done');
  }
  await b.close();
})();
