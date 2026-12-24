// Records the demo: real app footage timed to work/timeline.json, with title cards drawn in the page.
// Needs the app served at BASE (default http://localhost:8765/). Frames come from Chrome's screencast.
// Writes work/frames/*.jpg, work/frames.txt (ffmpeg concat list), work/captions.srt and ../screenshots/*.png.
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
const base = process.env.BASE ?? 'http://localhost:8765/';
const tl = JSON.parse(readFileSync('work/timeline.json', 'utf8'));
const S = Object.fromEntries(tl.scenes.map((s) => [s.scene, s]));
const W = 1280, H = 720, DPR = 1.5;
rmSync('work/frames', { recursive: true, force: true });
mkdirSync('work/frames', { recursive: true }); mkdirSync('../screenshots', { recursive: true });

const b = await chromium.launch({ channel: 'chrome' });
const c = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR, colorScheme: 'light' });
const p = await c.newPage();
const cdp = await c.newCDPSession(p);
const frames = [];
cdp.on('Page.screencastFrame', (f) => {
  const file = `frames/${String(frames.length).padStart(5, '0')}.jpg`;
  writeFileSync(`work/${file}`, Buffer.from(f.data, 'base64')); frames.push([f.metadata.timestamp, file]);
  cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
});
p.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await p.goto(base); await p.evaluate(() => { localStorage.clear(); window.print = () => {}; });
await p.reload(); await p.evaluate(() => { window.print = () => {}; }); await p.waitForTimeout(500);
await p.addStyleTag({ content: `
  .hl { outline: 5px solid #b8321f !important; outline-offset: 2px; }
  .bag.hl { outline-offset: -5px !important; }
  .top, .notice { display: none !important; }
  main { padding-bottom: 130px; }
  .plan { max-height: calc(100vh - 110px) !important; }
  body.focus .setup { display: none; }
  body.focus main { grid-template-columns: 1fr; }
  body.focus .plan { position: static; }
  #cap, #card, #sheet { zoom: .8; }
  #cap { position: fixed; z-index: 30; left: 50%; bottom: 20px; transform: translateX(-50%); width: max-content; max-width: 1320px; background: #14302a; color: #fff; font: 600 27px/1.35 "Segoe UI", sans-serif; padding: 10px 24px; text-align: center; text-wrap: balance; }
  #cap:empty { display: none; }
  #card { position: fixed; inset: 0; z-index: 20; background: #1e6b4a; color: #fff; font-family: Bahnschrift, sans-serif; font-stretch: 85%; display: flex; flex-direction: column; justify-content: center; gap: 30px; padding: 60px 110px 130px; border-top: 22px solid #ffcf33; }
  #card.light { background: #eef2ec; color: #14302a; }
  #card h1 { margin: 0; font-size: 170px; line-height: .95; }
  #card .sub { font-size: 50px; line-height: 1.2; max-width: 24em; }
  #card .by { font-size: 34px; }
  #card .row { font-size: 54px; line-height: 1.2; padding-left: 34px; border-left: 12px solid #ffcf33; opacity: 0; transition: opacity .35s; }
  #card .row.on { opacity: 1; }
  #sheet { position: fixed; inset: 0; z-index: 20; background: #fff; color: #000; padding: 40px 60px 140px; overflow: hidden; }
  #sheet .cards { display: grid; grid-template-columns: repeat(5, 1fr); gap: 18px; }
  #sheet article { border: 2px solid #000; padding: 14px 18px; font-size: 18px; }
  #sheet h2 { font-size: 40px; margin: 0 0 6px; } #sheet ul { list-style: none; margin: 0; padding: 0; } #sheet li::before { content: "☐ "; }` });

const card = (html, light) => p.evaluate(([h, l]) => {
  document.getElementById('card')?.remove();
  const d = document.createElement('div'); d.id = 'card'; if (l) d.className = 'light';
  d.innerHTML = h; document.body.append(d);
}, [html, light]);
const drop = (id) => p.evaluate((i) => document.getElementById(i)?.remove(), id);
const reveal = (i) => p.evaluate((k) => document.querySelectorAll('#card .row')[k]?.classList.add('on'), i);
const rows = (items) => items.map((t) => `<div class="row">${t}</div>`).join('');
const hl = (sel) => p.evaluate((q) => {
  document.querySelectorAll('.hl').forEach((e) => e.classList.remove('hl'));
  if (q) document.querySelectorAll(q).forEach((e) => e.classList.add('hl'));
}, sel);
const scrollPlan = (sel) => p.evaluate((q) => {
  const box = document.getElementById('plan'), el = q && document.querySelector(q);
  box.scrollTo({ top: el ? el.offsetTop - box.offsetTop - 12 : 0, behavior: 'smooth' });
}, sel);
const scrollPage = (sel) => p.evaluate((q) => {
  const el = q && document.querySelector(q);
  window.scrollTo({ top: el ? el.getBoundingClientRect().top + scrollY - 20 : 0, behavior: 'smooth' });
}, sel);
const focus = (on) => p.evaluate((v) => { document.body.classList.toggle('focus', v); window.scrollTo(0, 0); document.getElementById('plan').scrollTo(0, 0); }, on);
const bag = (n) => p.evaluate((k) => document.querySelectorAll('.bag')[k - 1].click(), n);
const shot = async (name) => {
  await p.evaluate(() => { const x = document.getElementById('cap'); if (x) x.style.visibility = 'hidden'; });
  await p.screenshot({ path: `../screenshots/${name}.png` });
  await p.evaluate(() => { const x = document.getElementById('cap'); if (x) x.style.visibility = ''; });
};
const setQty = (name, n) => p.evaluate(([w, v]) => {
  const li = [...document.querySelectorAll('.food li[data-id]')].find((l) => l.querySelector('.name').value === w);
  li.classList.add('hl'); const q = li.querySelector('.qty'); q.value = v; q.dispatchEvent(new Event('input'));
}, [name, n]);

// Captions: long lines are split at sentence ends and timed by length.
const caps = [];
for (const s of tl.scenes) for (const l of s.lines) {
  const parts = l.text.match(/[^.?!]+[.?!]+(\s|$)/g)?.map((x) => x.trim()) ?? [l.text];
  const merged = [];
  for (const x of parts) (merged.length && (merged.at(-1) + x).length < 95) ? merged.push(merged.pop() + ' ' + x) : merged.push(x);
  const total = merged.join('').length; let t = l.start;
  for (const x of merged) { const d = (l.end - l.start) * x.length / total; caps.push({ a: t, z: t + d, x }); t += d; }
}
const stamp = (t) => new Date(t * 1000).toISOString().slice(11, 23).replace('.', ',');
writeFileSync('work/captions.srt', caps.map((k, i) => `${i + 1}\n${stamp(k.a)} --> ${stamp(k.z)}\n${k.x}\n`).join('\n'));
await p.evaluate(() => { const d = document.createElement('div'); d.id = 'cap'; document.body.append(d); });

let t0 = 0;
const at = async (t) => { const w = t0 + t * 1000 - performance.now(); if (w > 0) await p.waitForTimeout(w); };
const line = (scene, i) => S[scene].lines[i].start;

await card('<h1>Friday Bags</h1><div class="sub">Split donated food fairly across weekend bags, and know exactly what to ask for.</div><div class="by">Aayush Shah</div>');
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W * DPR, maxHeight: H * DPR });
await p.waitForTimeout(400);
t0 = performance.now(); const wall0 = Date.now() / 1000;
await p.evaluate((list) => {
  const el = document.getElementById('cap'), s = performance.now();
  setInterval(() => { const t = (performance.now() - s) / 1000, k = list.find((q) => t >= q.a && t < q.z + 0.15); const x = k ? k.x : ''; if (el.textContent !== x) el.textContent = x; }, 60);
}, caps);

await at(S.problem.start);
await card(rows(['Many schools send food home on Fridays.', 'Volunteers pack it from whatever was donated.', 'No milk for one student. No stove for another. Never enough of everything.']), true);
for (let i = 0; i < 3; i++) { await at(line('problem', i)); await reveal(i); }

await at(S.shelf.start); await drop('card'); await hl('#shelf');
await at(line('shelf', 1)); await hl(''); await scrollPage('[aria-labelledby=h-bags]'); await p.waitForTimeout(700); await hl('#limits'); await shot('02-limits');

await at(S.plan.start); await hl(''); await focus(true); await scrollPlan('');
await at(line('plan', 0) + 0.8); await shot('01-plan'); await scrollPlan('#bagGrid');
await at(line('plan', 0) + 3.4); await hl('.bag.short');
await at(line('plan', 1)); await bag(9); await hl('.bag:nth-child(9), #bagDetail'); await p.waitForTimeout(300); await shot('03-bag-no-milk');
await at(line('plan', 2)); await bag(17); await hl('.bag:nth-child(17), #bagDetail');

await at(S.ask.start); await hl(''); await scrollPlan('');
await at(line('ask', 1)); await hl('#ask'); await p.waitForTimeout(200); await shot('04-ask-list');
await at(line('ask', 3)); await hl(''); await focus(false);
await p.evaluate(() => { const li = [...document.querySelectorAll('.food li[data-id]')].find((l) => l.querySelector('.name').value === 'Rice cakes'); window.scrollTo({ top: li.getBoundingClientRect().top + scrollY - 200, behavior: 'smooth' }); });
await at(line('ask', 3) + 1.3); await setQty('Rice cakes', 0);
await at(S.pack.start - 0.3); await setQty('Rice cakes', 9); await hl('');

await at(line('pack', 0) + 0.7);
await p.evaluate(() => {
  document.getElementById('printCards').click();
  const d = document.createElement('div'); d.id = 'sheet'; d.innerHTML = document.getElementById('print').innerHTML; document.body.append(d);
});
await p.waitForTimeout(200); await shot('05-bag-cards');
await at(line('pack', 1)); await drop('sheet'); await scrollPage(''); await scrollPlan('#skipped'); await hl('#finish');
await at(line('pack', 1) + 1.6); await p.evaluate(() => document.getElementById('finish').click()); await hl('#owedNote'); await scrollPlan('#owedNote');
await at(line('pack', 1) + 2.8); await hl('.food .qty, #owedNote');

await at(S.how.start); await hl('');
await card(rows(['Bags take turns asking. Stuck? Swap along a chain.', 'Same result as trying every possible packing, on 600 small cases.', 'A separate check goes over every plan.', 'Plain JavaScript. No libraries. Nothing uploaded.']), true);
for (let i = 0; i < 4; i++) { await at(line('how', i)); await reveal(i); }

await at(S.end.start);
await card(rows(['Next: try it with a real packing group. Always read the label.', 'Made with Claude Code. Synthetic voice. No AI in the app.', 'aayush10shah-tech.github.io/friday-bags']));
await at(line('end', 0)); await reveal(0);
await at(line('end', 1)); await reveal(1);
await at(line('end', 1) + 3); await reveal(2);
await at(tl.duration + 0.6);
await cdp.send('Page.stopScreencast');

const end = wall0 + tl.duration + 0.6;
const keep = frames.filter((f, i) => i === frames.length - 1 || frames[i + 1][0] > wall0);
let list = '';
keep.forEach(([t, file], i) => {
  const a = i ? Math.max(t, wall0) : wall0, z = i + 1 < keep.length ? keep[i + 1][0] : end;
  if (z > a) list += `file '${file}'\nduration ${(z - a).toFixed(4)}\n`;
});
list += `file '${keep.at(-1)[1]}'\n`;
writeFileSync('work/frames.txt', list);
console.log('frames', frames.length, 'kept', keep.length);
await c.close();

const m = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const mp = await m.newPage(); await mp.goto(base); await mp.waitForTimeout(500);
await mp.evaluate(() => document.getElementById('plan').scrollIntoView()); await mp.waitForTimeout(200);
await mp.screenshot({ path: '../screenshots/06-phone.png' });
await b.close();
