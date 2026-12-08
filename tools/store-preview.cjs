#!/usr/bin/env node
// App Store 預覽影片（App Preview），照九九流星隊的 tools/store-preview.cjs：用真的遊戲錄影，剪成約 27 秒、每段下面加一行字、帶遊戲自己合成的音樂與音效。
// Apple 規格：iPhone 886×1920 直式、15～30 秒、最高 30fps、H.264（.mp4）、聲音要立體聲 AAC。
// 用法：先開本機伺服器（python3 -m http.server 8124），node tools/store-preview.cjs [--lang zh-Hant,en,...]，輸出 store/preview/<語言>/preview-886x1920.mp4
// 段落與字幕在 store/listing.json 各語言的 preview（[片段, 字幕]），片段：day、read、order、versus、match、pet。需要 ffmpeg。
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { SAVE, URL, L } = require('./store-art.cjs');
const root = path.join(__dirname, '..');
const DEV = { w: 443, h: 960, s: 2 };   // 886×1920
const SEC = { day: 6, read: 5, order: 4.5, versus: 4.5, match: 4, pet: 3 };   // 每段幾秒（合計 27）
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : (process.argv[i + 1] || '').split(','); };
const langs = arg('lang', ['zh-Hant', 'en', 'ja', 'ko', 'es']);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tt-prev-'));
const capFont = n => 'data:font/woff2;base64,' + fs.readFileSync(path.join(root, 'store', 'fonts', n + '.woff2')).toString('base64');
const CAP_BOTTOM = 70;   // 字幕離畫面底部幾 px（壓在草地上，不擋鐘和答案卡）；兩個人一起的答案卡在最下面，字幕放中線
const wait = ms => new Promise(r => setTimeout(r, ms));

// 錄遊戲的聲音：遊戲只有一個 AudioContext，所有聲音都接到 destination；換成一個同時接到喇叭和錄音的節點（同九九）
const audioTap = () => {
  const AC = window.AudioContext, realDest = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'destination').get;
  window.AudioContext = window.webkitAudioContext = class extends AC {
    constructor(o) {
      super(o); const d = realDest.call(this), tap = this.createGain(), ms = this.createMediaStreamDestination();
      tap.connect(d); tap.connect(ms); this._tap = tap;
      const mr = new MediaRecorder(ms.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 192000 }), chunks = [];
      mr.ondataavailable = e => e.data.size && chunks.push(e.data); mr.start(500);
      window.__aud = { at: Date.now() / 1000, stop: () => new Promise(r => { mr.onstop = async () => { const b = new Uint8Array(await new Blob(chunks).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); r(btoa(s)); }; mr.stop(); }) };
    }
    get destination() { return this._tap || realDest.call(this); }
  };
};
// 開一個會錄影的頁面：Chrome 的畫面串流（CDP screencast）收原解析度的 JPEG
// music：各段只錄音效（music 關），音樂另外錄一整條（bed）墊在底下，段落切換時音樂才不會斷掉重來
async function rec(browser, lang, name, music = false) {
  const ctx = await browser.newContext({ viewport: { width: DEV.w, height: DEV.h }, deviceScaleFactor: DEV.s, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.addInitScript(audioTap);
  const save = JSON.parse(SAVE(lang, true)); save.set.music = music;
  await page.addInitScript(`if (!sessionStorage.x) { sessionStorage.x = 1; localStorage.setItem('tick-town-v1', ${JSON.stringify(JSON.stringify(save))}); }`);
  await page.goto(URL); await wait(2300);
  await page.mouse.click(5, DEV.h - 5);   // 碰一下才會出聲（瀏覽器規定）；點在草地角落，不會按到東西
  const dir = fs.mkdtempSync(path.join(tmp, name + '-')), frames = [], t0 = Date.now() / 1000;
  const cdp = await ctx.newCDPSession(page);
  cdp.on('Page.screencastFrame', e => {
    const f = path.join(dir, `f${String(frames.length).padStart(6, '0')}.jpg`);
    fs.writeFileSync(f, Buffer.from(e.data, 'base64')); frames.push([f, Date.now() / 1000]);
    cdp.send('Page.screencastFrameAck', { sessionId: e.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 886, maxHeight: 1920, everyNthFrame: 1 });
  return { ctx, page, cdp, frames, dir, t0, t: () => Date.now() / 1000 - t0 };
}
async function done(r) {
  await r.cdp.send('Page.stopScreencast').catch(() => {}); await wait(200);
  const au = await r.page.evaluate(async () => window.__aud ? { at: window.__aud.at, b: await window.__aud.stop() } : null).catch(() => null);
  await r.ctx.close();
  if (au) { fs.writeFileSync(r.dir + '.webm', Buffer.from(au.b, 'base64')); r.aud = { file: r.dir + '.webm', off: au.at - r.t0 }; }
  const fr = r.frames, list = path.join(r.dir, 'list.txt');
  const lines = fr.map(([f, ts], i) => `file '${f}'\nduration ${Math.max(0.001, (i + 1 < fr.length ? fr[i + 1][1] : ts + 0.5) - (i ? ts : r.t0)).toFixed(4)}`);
  fs.writeFileSync(list, lines.join('\n') + `\nfile '${fr[fr.length - 1][0]}'\n`);
  const out = r.dir + '.mp4';
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-vf', 'scale=886:1920,fps=30,format=yuv420p', '-c:v', 'libx264', '-preset', 'fast', '-crf', '16', out]);
  return { file: out, aud: r.aud };
}

// 各段：進到遊戲、記下開始的時間（ev.start），照著玩幾下
const CLIP = {
  // 小鎮的一天：指針一格一格轉到目標（每格「咔」一聲），撥對了動物走出門
  async day(r) {
    const p = r.page; await p.click('[data-mode=day]'); const start = r.t(); await wait(1300);
    await p.evaluate(() => new Promise(res => {
      const T = window.__tt, c = T.clock2, tgt = T.Day.target(); let tot = c.get().tot;
      const step = () => { const d = ((tgt - tot) % 720 + 720) % 720; if (!d) { c.onChange(tot, false); return res(); } tot += 5; c.set(Math.floor(tot / 60) % 24, tot % 60); c.onChange(tot, true); T.SFX.tick(); setTimeout(step, 85); };
      step();
    }));
    await wait(3500); return start;
  },
  // 幾點了：先點一張錯的（提示出來），再點對的
  async read(r) {
    const p = r.page; await p.click('[data-mode=read]'); await wait(200);
    for (let k = 0; k < 12 && await p.isHidden('#read-opts'); k++) await p.evaluate(() => { const T = window.__tt, q = T.Read.q(); delete T.DB().facts[`r:${q.h}:${q.m}`]; T.Read.start(); });
    const start = r.t(); await wait(1200);
    const bad = await p.$('#read-opts .opt[data-t=hourLate]') || await p.$('#read-opts .opt:not([data-t=ok])'); if (bad) await bad.click();
    await wait(2000); await p.click('#read-opts .opt[data-t=ok]'); await wait(1800); return start;
  },
  async order(r) {
    const p = r.page; await p.click('[data-mode=order]'); const start = r.t(); await wait(1000);
    const ts = await p.evaluate(() => window.__tt.Order.s().q.cards.map(c => c.t)), sorted = ts.slice().sort((a, b) => a - b);
    for (const t of sorted) { await p.click(`#ogrid .ocard[data-i="${ts.indexOf(t)}"]`); await wait(650); }
    await wait(1500); return start;
  },
  // 兩個人一起：快問快答跟機器人，小隊長連續搶答
  async versus(r) {
    const p = r.page; await p.click('[data-mode=versus]'); await p.click('[data-game=quick]'); await p.click('[data-opp=cpu]'); await p.click('#vs-start'); await wait(300); const start = r.t();
    for (let i = 0; i < 3; i++) { await wait(1100); await p.click('#v-optsA .opt[data-t=ok]').catch(() => {}); }
    await wait(1500); return start;
  },
  async match(r) {
    const p = r.page; await p.click('[data-mode=match]'); const start = r.t(); await wait(700);
    for (let k = 0; k < 2; k++) {
      const [a, b] = await p.evaluate(k => { const c = window.__tt.Match.s().cards, id = [...new Set(c.map(x => x.i))][k]; return c.map((x, j) => x.i === id ? j : -1).filter(j => j >= 0); }, k);
      await p.click(`#mgrid .mcard[data-i="${a}"]`); await wait(500); await p.click(`#mgrid .mcard[data-i="${b}"]`); await wait(1200);
    }
    await wait(800); return start;
  },
  async pet(r) {
    const p = r.page; await p.click('#go-pet'); const start = r.t(); await wait(800);
    await p.click('[data-care=cookie]').catch(() => {}); await wait(1000); await p.click('[data-care=berry]').catch(() => {}); await wait(1400); return start;
  },
};

// 字幕圖（日文在 listing.json 用「|」標可以換行的地方，Chromium 的 auto-phrase 會切在詞中間）：886 寬的透明 PNG，奶油色圓角底＋咖啡色大字（跟截圖說明同一套字型）
async function capPng(browser, lang, text, f) {
  const ctx = await browser.newContext({ viewport: { width: 886, height: 220 }, deviceScaleFactor: 1 }); const page = await ctx.newPage();
  const fam = lang === 'ja' ? 'CapJa' : 'Cap';
  await page.setContent(`<html><head><style>
    @font-face{font-family:'Cap';font-weight:900;src:url(${capFont('cap-chiron-900')})}
    @font-face{font-family:'CapJa';font-weight:900;src:url(${capFont('cap-zenmaru-900')})}
    html,body{margin:0;background:transparent}
    div{margin:20px auto 0;width:fit-content;max-width:820px;box-sizing:border-box;padding:18px 36px;border-radius:44px;background:rgba(255,250,242,.94);border:4px solid #f4a3b8;box-shadow:0 8px 0 rgba(150,70,95,.22);
      font:900 ${lang === 'en' || lang === 'es' ? 50 : 58}px/1.2 '${fam}',system-ui;color:#5b3a2e;text-align:center;text-wrap:balance;word-break:keep-all}
  </style></head><body><div>${text.replace(/\|/g, '<wbr>')}</div></body></html>`);
  await page.evaluate(() => document.fonts.ready); await wait(150);
  const box = await page.locator('div').boundingBox();
  await page.screenshot({ path: f, omitBackground: true, clip: { x: 0, y: 0, width: 886, height: Math.ceil(box.y + box.height + 20) } });
  await ctx.close();
}

(async () => {
  try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { console.error('需要 ffmpeg'); process.exit(1); }
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  try {
    for (const lang of langs) {
      const plan = L[lang].preview; if (!plan) { console.error('listing.json 沒有', lang, 'preview'); continue; }
      const parts = [];
      for (const [i, [k, text]] of plan.entries()) {
        const r = await rec(browser, lang, k), ss = Math.max(0, (await CLIP[k](r)) - 0.2), x = await done(r), d = SEC[k];
        const cap = path.join(tmp, `${lang}-${i}.png`), outp = path.join(tmp, `${lang}-${i}.mov`);
        await capPng(browser, lang, text, cap);
        // 聲音：錄音比錄影晚 off 秒開始，畫面的第 ss 秒＝錄音的第 ss − off 秒（還沒開始錄就補靜音）；頭尾淡入淡出，段落接起來才不會「啪」一聲
        const aud = x.aud, ain = aud ? ['-i', aud.file] : ['-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000'];
        const af = aud ? `[2:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${Math.round(Math.max(0, aud.off - ss) * 1000)}:all=1,atrim=start=${Math.max(0, ss - aud.off)}:duration=${d},asetpts=PTS-STARTPTS,apad,atrim=0:${d},afade=t=in:d=0.08,afade=t=out:st=${d - 0.15}:d=0.15[a]` : `[2:a]atrim=0:${d}[a]`;
        execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(ss), '-t', String(d), '-i', x.file, '-i', cap, ...ain,
          '-filter_complex', `[0:v]scale=886:1920,fps=30,setsar=1,tpad=stop_mode=clone:stop_duration=${d}[v];[v][1:v]overlay=0:${k === 'versus' ? '(H-h)/2' : `H-h-${CAP_BOTTOM}`}[vo];${af}`, '-map', '[vo]', '-map', '[a]',
          '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'pcm_s16le', '-t', String(d), outp]);
        parts.push(outp); console.log(' ', lang, k, aud ? 'audio' : 'no audio');
      }
      // 一整條音樂：停在主選單（白天的音樂盒 town，沒有鼓），錄 total + 2 秒。遊戲中的 play 有低音鼓，墊在整支影片下面太搶（Ian 2026-12-07）
      const total = plan.reduce((a, [k]) => a + SEC[k], 0);
      const br = await rec(browser, lang, 'bed', true); const bs = br.t() + 0.6; await wait((total + 2) * 1000);
      const bed = (await done(br)).aud; if (!bed) console.error('  沒錄到音樂', lang);
      const list = path.join(tmp, `${lang}.txt`); fs.writeFileSync(list, parts.map(p => `file '${p}'`).join('\n'));
      const dir = path.join(root, 'store', 'preview', lang); fs.mkdirSync(dir, { recursive: true });
      const out = path.join(dir, 'preview-886x1920.mp4');
      const mix = bed ? ['-i', bed.file, '-filter_complex', `[1:a]aresample=48000,aformat=channel_layouts=stereo,atrim=start=${Math.max(0, bs - bed.off)}:duration=${total},asetpts=PTS-STARTPTS,afade=t=in:d=0.3,afade=t=out:st=${total - 1.5}:d=1.5[m];[0:a][m]amix=inputs=2:normalize=0:duration=first,loudnorm=I=-16:TP=-1.5[a]`, '-map', '0:v', '-map', '[a]'] : ['-af', 'loudnorm=I=-16:TP=-1.5'];
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, ...mix,
        '-c:v', 'libx264', '-profile:v', 'high', '-level', '4.0', '-b:v', '11M', '-maxrate', '12M', '-bufsize', '24M', '-pix_fmt', 'yuv420p', '-r', '30', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-ac', '2', '-movflags', '+faststart', out]);
      console.log(lang, out);
    }
  } finally { await browser.close(); }
})();
