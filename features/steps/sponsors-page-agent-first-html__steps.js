import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {spawn, spawnSync} from 'node:child_process';

const require = createRequire(import.meta.url);
const {Given, When, Then, setDefaultTimeout} = require('@cucumber/cucumber');
setDefaultTimeout(115000);

const root = process.cwd();
const P = 'sponsors-page-agent-first-html: ';
const SPONSORS = 'dist/sponsors/index.html';
const CANONICAL = 'https://stack.menu/sponsors/';
const skip = /(^|\/)(node_modules|dist|\.generated|\.git|\.kogen)(\/|$)/;
const tail = text => String(text).split('\n').slice(-40).join('\n');

let copy = null;
function builtCopy() {
  if (copy) return copy;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sponsors-agent-first-'));
  fs.cpSync(root, dir, {recursive: true, filter: src => !skip.test(path.relative(root, src).split(path.sep).join('/'))});
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(dir, 'node_modules'));
  const script = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).scripts.build;
  const bin = path.join(dir, 'node_modules', '.bin');
  const r = spawnSync('sh', ['-c', script], {cwd: dir, encoding: 'utf8', timeout: 100000, env: {...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}`, NO_COLOR: '1'}});
  assert.equal(r.status, 0, `${P}build of the copy finished with code ${r.status}\n${tail(r.stdout)}\n${tail(r.stderr)}`);
  copy = dir;
  return dir;
}
const read = file => {
  const full = path.join(builtCopy(), file);
  assert.ok(fs.existsSync(full), `${P}${file} does not exist in the built copy`);
  return fs.readFileSync(full, 'utf8');
};
const walk = (dir, out = []) => {
  for (const e of fs.readdirSync(dir, {withFileTypes: true})) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
};

const ENTITIES = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' '};
const decode = s => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
  if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
  return ENTITIES[e.toLowerCase()] ?? m;
});
const plain = html => decode(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const mainOf = html => {
  const m = /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(html);
  assert.ok(m, `${P}the page has no main element`);
  return m[1];
};
// The text blocks of the page in reading order: headings, paragraphs, list items and captions.
const blocksOf = main => [...main.matchAll(/<(h[1-6]|p|li|figcaption)\b[^>]*>([\s\S]*?)<\/\1>/g)].map(m => ({tag: m[1], text: plain(m[2])}));
// Groups of content that follow the first h1: split at each heading, so a lead line and
// the text under it, or a heading and the text under it, form one group.
function groupBlocks(html) {
  const blocks = blocksOf(mainOf(html));
  const h1 = blocks.findIndex(b => b.tag === 'h1');
  assert.ok(h1 >= 0, `${P}the page has no h1 heading`);
  const out = [];
  let current = [];
  for (const b of blocks.slice(h1 + 1)) {
    if (/^h[1-6]$/.test(b.tag) && current.length) { out.push(current); current = []; }
    current.push(b);
  }
  if (current.length) out.push(current);
  return out.map(g => g.map(b => b.text));
}
const groups = html => groupBlocks(html).map(g => g.join(' '));
const sponsorsHtml = () => read(SPONSORS);
const firstGroup = () => {
  const g = groups(sponsorsHtml());
  assert.ok(g.length, `${P}no content follows the page heading`);
  return g[0];
};
const offerBlocks = () => {
  const g = groupBlocks(sponsorsHtml()).find(b => /\blogo\b/i.test(b.join(' ')) && /homepage/i.test(b.join(' ')));
  assert.ok(g, `${P}no section describes the offer (the logo on the homepage Sponsored section)`);
  return g;
};
const anchors = html => [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map(m => ({attrs: m[1], href: (/\shref="([^"]*)"/.exec(m[1]) || [])[1], text: plain(m[2])}));

// ---- Scenario 1
Given(P + 'a built copy of the project', function () { builtCopy(); });

Then(P + 'the first group after the page heading presents the coding-agent session as the primary use case', function () {
  const t = firstGroup();
  assert.match(t, /coding[- ]agent/i, `${P}first group after the h1 does not mention the coding agent: ${t}`);
  assert.match(t, /\bsession\b/i, `${P}first group after the h1 does not mention the session: ${t}`);
  assert.match(t, /\bprimary\b/i, `${P}first group after the h1 does not call it the primary use case: ${t}`);
});

Then(P + 'the first group states when an optional disclosed sponsor tool fits a developer\'s task', function () {
  const t = firstGroup();
  assert.match(t, /\boptional\b/i, `${P}first group does not say the tool is optional: ${t}`);
  assert.match(t, /\bdisclosed\b|\blabell?ed\b|Paid sponsor of Stack Menu/i, `${P}first group does not say the tool is disclosed: ${t}`);
  assert.match(t, /\bsponsor/i, `${P}first group does not mention the sponsor tool: ${t}`);
  assert.match(t, /\b(fits?|fitting|suits?|matches)\b/i, `${P}first group does not say when the tool fits: ${t}`);
  assert.match(t, /\btask\b/i, `${P}first group does not tie the fit to the developer's task: ${t}`);
});

Then(P + 'the first group states what the agent does after the user chooses the tool', function () {
  const t = firstGroup();
  const m = /\b(after|once)\b[^.?!]*\b(chooses?|picks?|selects?|decides?)\b/i.exec(t);
  assert.ok(m, `${P}first group does not say what happens after the user chooses the tool: ${t}`);
  const rest = t.slice(m.index);
  assert.match(rest, /\bagent\b[^.?!]*\b(sets? up|creates?|configures?|explains?|runs?|installs?|writes?|generates?|adds?|helps?)\b|\b(sets? up|creates?|configures?|explains?|installs?|writes?|generates?|helps?)\b/i, `${P}first group names no agent action after the choice: ${t}`);
  assert.match(t, /\bagent\b/i, `${P}first group does not name the agent: ${t}`);
});

// ---- Scenario 2
Then(P + 'the page keeps the real Bruno demo and its control case', function () {
  const html = sponsorsHtml();
  const text = plain(mainOf(html));
  assert.match(html, /<video\b[^>]*>[\s\S]*?\/media\/stack-menu-bruno-agent-demo\.mp4/, `${P}the Bruno demo video is gone`);
  assert.match(html, /poster="\/media\/stack-menu-bruno-agent-demo\.jpg"/, `${P}the Bruno demo poster is gone`);
  assert.match(text, /Real Claude Code session/, `${P}the real-session caption is gone`);
  assert.match(text, /When staff update the tracking status by hand, Bruno stays out of the answer/, `${P}the control case (Bruno stays out when staff update tracking by hand) is gone`);
  assert.match(text, /After I choose Bruno, Claude creates an EasyPost collection/, `${P}the Bruno demo description is gone`);
});

Then(P + 'the page keeps the sponsor profile, the editorial independence statement and the homepage card explanation', function () {
  const html = sponsorsHtml();
  const text = plain(mainOf(html));
  assert.ok(anchors(mainOf(html)).some(a => a.href === '/sponsors/bruno/'), `${P}the link to the Bruno sponsor profile is gone`);
  assert.match(text, /does not change stack recommendations or their rankings/i, `${P}the editorial independence statement is gone`);
  assert.match(text, /\bSponsored\b[^.]*\bhomepage\b|\bhomepage\b[^.]*\bSponsored\b/, `${P}the homepage Sponsored card explanation is gone`);
});

Then(P + 'the page text makes no measured agent share, guaranteed mention or automatic inclusion claim', function () {
  const text = plain(mainOf(sponsorsHtml()));
  const banned = [
    [/guarant/i, 'a guarantee word'],
    [/automatic/i, 'an automatic-inclusion word'],
    [/\bevery (agreement|sponsorship|sponsor|deal|contract)\b/i, 'an every-agreement claim'],
    [/\ball (agreements|sponsorships|sponsors)\b/i, 'an all-agreements claim'],
    [/\b\d[\d.,]*\s*(%|percent|per cent)/i, 'a percentage figure'],
    [/\bagent (share|traffic)\b|\bshare of (agent|traffic|visits|visitors)\b/i, 'an agent share claim'],
  ];
  for (const [re, what] of banned) assert.doesNotMatch(text, re, `${P}the page text contains ${what}: ${re.exec(text)?.[0]}`);
});

// ---- Scenario 3
Then(P + 'the built HTML has no price, discount, traffic or campaign figure', function () {
  const text = plain(sponsorsHtml());
  const banned = [
    [/[$€£]\s?\d|\d\s?[$€£]/, 'a currency figure'],
    [/\b\d[\d.,]*\s*(usd|eur|gbp|dollars?|euros?)\b/i, 'a price in a currency name'],
    [/\b\d[\d.,]*\s*(\/|per)\s*(month|mo|year|yr|week|placement|slot)\b/i, 'a recurring price'],
    [/\bdiscounts?\b/i, 'a discount'],
    [/\b\d[\d.,]*\s*[kKmM]?\+?\s*(visitors?|visits?|views|page ?views|impressions|clicks|sessions|users|readers|downloads|requests)\b/i, 'a traffic figure'],
    [/\b(traffic|visitors|visits|clicks|impressions|campaigns?)\b[^.]{0,40}\b\d[\d.,]*\b|\b\d[\d.,]*\b[^.]{0,40}\b(traffic|campaigns?)\b/i, 'a traffic or campaign figure'],
    [/\b\d[\d.,]*\s*%/, 'a percentage figure'],
  ];
  for (const [re, what] of banned) assert.doesNotMatch(text, re, `${P}the built HTML contains ${what}: ${re.exec(text)?.[0]}`);
});

Then(P + 'the built HTML has no Plausible or Cloudflare mention and no dashboard link', function () {
  const html = sponsorsHtml();
  assert.doesNotMatch(html, /plausible/i, `${P}the built HTML mentions Plausible`);
  assert.doesNotMatch(html, /cloudflare/i, `${P}the built HTML mentions Cloudflare`);
  assert.doesNotMatch(html, /dashboard/i, `${P}the built HTML mentions a dashboard`);
});

// The visitor protections paragraph states exactly these source facts, one per sentence pattern.
const PROTECTION_FACTS = [
  [/\bguides can be read without an account\b/i, 'guides can be read without an account'],
  [/\baggregate pageviews are measured only on https:\/\/stack\.menu\b/i, 'aggregate pageviews are measured only on https://stack.menu'],
  [/\blocal and preview hostnames do not load that measurement\b/i, 'local and preview hostnames do not load that measurement'],
  [/\brequirement fields\b[^.]*\bquery parameters\b[^.]*\bURL fragments\b[^.]*\bnot included\b/i, 'requirement fields, page query parameters and URL fragments are not included'],
  [/\binquiry opens the visitor['’]s email client\b/i, 'the inquiry opens the visitor\'s email client'],
  [/\bvisitor should not send passwords or access tokens\b/i, 'the visitor should not send passwords or access tokens'],
];
Then(P + 'the visitor protections explanation is in the same section as the offer', function () {
  const blocks = offerBlocks();
  const t = blocks.join(' ');
  assert.match(t, /Paid sponsor of Stack Menu/, `${P}the offer section does not state the disclosure label: ${t}`);
  assert.match(t, /\boptional\b/i, `${P}the offer section does not say mentions are optional: ${t}`);
  const para = blocks.find(x => /^Visitor protections\b/.test(x));
  assert.ok(para, `${P}the offer section has no visitor protections paragraph: ${t}`);
  for (const [re, what] of PROTECTION_FACTS) assert.match(para, re, `${P}the visitor protections paragraph does not state that ${what}: ${para}`);
  // No other facts: every sentence after the lead-in must be one of the source facts.
  const sentences = para.replace(/^Visitor protections\.?\s*/, '').split(/(?<=\.)\s+/).filter(Boolean);
  for (const sentence of sentences) assert.ok(PROTECTION_FACTS.some(([re]) => re.test(sentence)), `${P}the visitor protections paragraph states something beyond the source facts: ${sentence}`);
  const banned = [/plausible/i, /cloudflare/i, /dashboard/i, /\bpric/i, /discount/i, /traffic/i, /campaign/i, /guarant/i, /referral/i, /leave\w*\s+(it|the tool|the product)\s+out/i, /\d/];
  for (const re of banned) assert.doesNotMatch(para, re, `${P}the visitor protections paragraph contains ${re}: ${para}`);
});

// ---- Scenario 4
// The published sponsors inquiry mailbox, as the page has published it since "Publish the sponsorship page".
// content/contact.json lists tools@optimum.ba for tool suggestions and documentation corrections, which is a
// different purpose, so it is the wrong recipient for sponsorship inquiries.
const INQUIRY_MAILBOX = 'almir@optimum.ba';
const INQUIRY_SUBJECT = 'Stack Menu sponsorship';
const inquiryLinks = () => anchors(mainOf(sponsorsHtml())).filter(a => a.href && (/^mailto:/i.test(a.href) || /^\/contact\/?(\?|#|$)/.test(a.href)));

Then(P + 'the page has a plain inquiry link with link text', function () {
  const links = inquiryLinks();
  assert.ok(links.length, `${P}the page has no mailto or /contact/ inquiry link`);
  for (const a of links) {
    assert.ok(a.text.length > 0, `${P}inquiry link ${a.href} has no link text`);
    assert.doesNotMatch(a.attrs, /\sonclick=|\srole="button"/i, `${P}inquiry link ${a.href} is script driven`);
  }
  assert.equal(anchors(mainOf(sponsorsHtml())).filter(a => /^\s*(javascript:|#|$)/i.test(a.href || '')).length, 0, `${P}the page has a script-only or empty link`);
});

Then(P + 'following the inquiry link reaches the existing verified product contact', function () {
  const links = inquiryLinks();
  assert.ok(links.length, `${P}the page has no mailto inquiry link`);
  for (const a of links) {
    assert.match(a.href, /^mailto:/i, `${P}inquiry link ${a.href} is not a mailto link to the published sponsors inquiry mailbox`);
    const [rawTo, query = ''] = a.href.slice(7).split('?');
    const to = decodeURIComponent(rawTo).toLowerCase();
    assert.equal(to, INQUIRY_MAILBOX, `${P}inquiry link ${a.href} goes to ${to}, not the published sponsors inquiry mailbox ${INQUIRY_MAILBOX}`);
    assert.equal(new URLSearchParams(query).get('subject'), INQUIRY_SUBJECT, `${P}inquiry link ${a.href} does not carry the subject "${INQUIRY_SUBJECT}"`);
  }
});

// ---- Scenario 5
const opened = [];
When(P + 'an anonymous visitor opens the built page {string}', function (route) {
  const file = route === '/' ? 'dist/index.html' : `dist${route}index.html`;
  opened.push({route, html: read(file)});
});

Then(P + 'each opened page has a crawlable footer link that reaches the built sponsors page', function () {
  assert.ok(opened.length, `${P}no page was opened`);
  for (const {route, html} of opened) {
    const foot = /<footer\b[\s\S]*?<\/footer>/.exec(html);
    assert.ok(foot, `${P}${route} has no footer`);
    const link = anchors(foot[0]).find(a => a.href === '/sponsors/');
    assert.ok(link && link.text, `${P}the ${route} footer has no plain link with text to /sponsors/`);
  }
  assert.ok(fs.existsSync(path.join(builtCopy(), SPONSORS)), `${P}${SPONSORS} does not exist`);
});

Then(P + 'the sitemap lists the sponsors page exactly once', function () {
  const locs = [...read('dist/sitemap.xml').matchAll(/<loc>([^<]*)<\/loc>/g)].map(m => m[1]).filter(u => /\/sponsors\/?$/.test(u));
  assert.deepEqual(locs, [CANONICAL], `${P}sitemap /sponsors/ entries: ${JSON.stringify(locs)}`);
});

Then(P + 'the sponsors page has one canonical URL, a title and a description and no second route', function () {
  const html = sponsorsHtml();
  const canon = [...html.matchAll(/<link\b[^>]*rel="canonical"[^>]*>/g)].map(m => (/href="([^"]*)"/.exec(m[0]) || [])[1]);
  assert.deepEqual(canon, [CANONICAL], `${P}canonical links on /sponsors/: ${JSON.stringify(canon)}`);
  const title = (/<title>([\s\S]*?)<\/title>/.exec(html) || [])[1];
  assert.ok(title && /sponsor/i.test(decode(title)), `${P}title is missing or does not name sponsorship: ${title}`);
  const desc = [...html.matchAll(/<meta\b[^>]*name="description"[^>]*>/g)].map(m => decode((/content="([^"]*)"/.exec(m[0]) || [])[1] || ''));
  assert.equal(desc.length, 1, `${P}expected one meta description, found ${desc.length}`);
  assert.equal(desc[0], 'What sponsorship includes and how Stack Menu keeps recommendations independent.', `${P}the meta description is not the current published description: ${desc[0]}`);
  const dist = path.join(builtCopy(), 'dist');
  const same = walk(dist).filter(f => f.endsWith('.html')).filter(f => fs.readFileSync(f, 'utf8').includes(`rel="canonical" href="${CANONICAL}"`)).map(f => path.relative(dist, f));
  assert.deepEqual(same, ['sponsors/index.html'], `${P}pages whose canonical URL is /sponsors/: ${JSON.stringify(same)}`);
});

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const MIME = {'.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.mp4': 'video/mp4', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8'};

// Serves the built dist directory on an ephemeral loopback port, so root-relative assets load as they do on the site.
function serveDist(dist) {
  const server = http.createServer((req, res) => {
    let rel = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (rel.endsWith('/')) rel += 'index.html';
    const file = path.join(dist, path.normalize(rel));
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, {'content-type': MIME[path.extname(file)] || 'application/octet-stream'});
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

// Opens /sponsors/ in headless Google Chrome at each viewport width (DevTools protocol, no new dependency) and
// returns document.documentElement.scrollWidth. A missing Chrome or any failed measurement rejects.
async function measureScrollWidths(dist, widths) {
  assert.ok(fs.existsSync(CHROME), `${P}Google Chrome is missing at ${CHROME}`);
  assert.equal(typeof WebSocket, 'function', `${P}this Node has no WebSocket client for the Chrome DevTools protocol`);
  const server = await serveDist(dist);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'sponsors-chrome-'));
  const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], {stdio: ['ignore', 'ignore', 'pipe']});
  const timer = setTimeout(() => chrome.kill('SIGKILL'), 80000);
  try {
    const port = await new Promise((resolve, reject) => {
      let err = '';
      chrome.stderr.on('data', d => { err += d; const m = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//.exec(err); if (m) resolve(Number(m[1])); });
      chrome.on('error', reject);
      chrome.on('exit', code => reject(new Error(`${P}Chrome exited with code ${code} before it was ready: ${err.slice(-500)}`)));
    });
    const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, {method: 'PUT'})).json();
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = () => reject(new Error(`${P}could not connect to Chrome DevTools`)); });
    let id = 0;
    const pending = new Map();
    const waiters = [];
    ws.onmessage = ev => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); if (msg.error) p.reject(new Error(JSON.stringify(msg.error))); else p.resolve(msg.result); }
      else if (msg.method) for (const w of waiters.splice(0)) w(msg);
    };
    const send = (method, params = {}) => new Promise((resolve, reject) => { const i = ++id; pending.set(i, {resolve, reject}); ws.send(JSON.stringify({id: i, method, params})); });
    const event = name => new Promise(resolve => { const w = msg => (msg.method === name ? resolve(msg) : waiters.push(w)); waiters.push(w); });
    await send('Page.enable');
    const out = {};
    for (const width of widths) {
      await send('Emulation.setDeviceMetricsOverride', {width, height: 900, deviceScaleFactor: 1, mobile: false});
      const loaded = event('Page.loadEventFired');
      await send('Page.navigate', {url: `http://127.0.0.1:${server.address().port}/sponsors/`});
      await loaded;
      const r = await send('Runtime.evaluate', {expression: '(async()=>{await document.fonts.ready;return {scroll:document.documentElement.scrollWidth,inner:window.innerWidth,h1:(document.querySelector("main h1")||{}).textContent||""}})()', awaitPromise: true, returnByValue: true});
      assert.ok(!r.exceptionDetails, `${P}the measurement at ${width} pixels failed: ${JSON.stringify(r.exceptionDetails)}`);
      assert.equal(r.result.value.h1, 'Sponsor Stack Menu', `${P}the sponsors page did not load at ${width} pixels`);
      assert.equal(r.result.value.inner, width, `${P}the viewport is ${r.result.value.inner} pixels, not ${width}`);
      out[width] = r.result.value.scroll;
    }
    ws.close();
    return out;
  } finally {
    clearTimeout(timer);
    const gone = new Promise(resolve => (chrome.exitCode !== null || chrome.signalCode !== null ? resolve() : chrome.once('exit', resolve)));
    chrome.kill('SIGKILL');
    await gone;
    server.close();
    try { fs.rmSync(profile, {recursive: true, force: true, maxRetries: 5, retryDelay: 200}); } catch { /* temporary profile; the measurement is already taken */ }
  }
}

Then(P + 'the sponsors page scroll width in headless Google Chrome is no wider than the viewport at 360 and at 1280 pixels', async function () {
  const widths = await measureScrollWidths(path.join(builtCopy(), 'dist'), [360, 1280]);
  for (const w of [360, 1280]) assert.ok(widths[w] <= w, `${P}documentElement.scrollWidth is ${widths[w]} at a ${w} pixel viewport`);
});
