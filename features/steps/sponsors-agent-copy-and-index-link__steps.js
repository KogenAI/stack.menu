import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';

const require = createRequire(import.meta.url);
const {Given, Then, setDefaultTimeout} = require('@cucumber/cucumber');
setDefaultTimeout(115000);

const root = process.cwd();
const P = 'sponsors-agent-copy-and-index-link: ';
const skip = /(^|\/)(node_modules|dist|\.generated|\.git|\.kogen)(\/|$)/;
const tail = text => String(text).split('\n').slice(-40).join('\n');
const sha = data => createHash('sha256').update(data).digest('hex');

let copy = null;
function builtCopy() {
  if (copy) return copy;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sponsors-agent-copy-'));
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

// The agent-readable copies of the sponsors page that the build writes.
const COPIES = ['dist/sponsors.md', 'dist/agent-content/sponsors.md'];
const INDEX = 'dist/llms.txt';
const HTML = 'dist/sponsors/index.html';
// The published sponsors inquiry mailbox and subject, as the public page has published them.
const INQUIRY = 'mailto:almir@optimum.ba?subject=Stack%20Menu%20sponsorship';
// The Bruno demo as one natural readable line: the link, then the real-session caption.
const DEMO_LINE = '[Watch the Bruno demo](/media/stack-menu-bruno-agent-demo.mp4) — Real Claude Code session · 56 seconds · no audio';

const plain = md => md.replace(/\*\*/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim();
const headingOf = line => /^(#{1,6}) (.*)$/.exec(line);
// Sections of a Markdown file split at every heading: {level, title, body} in reading order.
function sectionsOf(md) {
  const out = [{level: 0, title: '', body: []}];
  for (const line of md.split('\n')) {
    const h = headingOf(line);
    if (h) out.push({level: h[1].length, title: h[2].trim(), body: []}); else out[out.length - 1].body.push(line);
  }
  return out.map(s => ({...s, text: s.body.join('\n').trim()}));
}
const linksOf = md => [...md.matchAll(/\[([^\]]*)\]\(([^)\s]+)\)/g)].map(m => ({label: m[1], href: m[2]}));

// The opening section is the text between the first h1 and the next heading. The copy begins with the h1:
// the web-only back link of the public page is not part of the agent-readable copy.
function opening(file) {
  const md = read(file);
  assert.ok(/^# Sponsor Stack Menu\n/.test(md), `${P}${file} does not begin with the sponsorship title: ${md.split('\n').slice(0, 3).join(' | ')}`);
  const secs = sectionsOf(md);
  assert.equal(secs[1].level, 1, `${P}${file}: the first heading is not the h1`);
  const text = plain(secs[1].text);
  assert.ok(text, `${P}${file} has no text between the h1 and the next heading`);
  return text;
}
const eachCopy = fn => { for (const file of COPIES) fn(file); };

Given(P + 'a built copy of the project', function () { builtCopy(); });

// ---- Scenario 1
Then(P + 'the agent-readable sponsorship copy opens with the coding-agent session as the primary use case', function () {
  eachCopy(file => {
    const t = opening(file);
    assert.match(t, /coding[- ]agent/i, `${P}${file}: the opening section does not mention the coding agent: ${t}`);
    assert.match(t, /\bsession\b/i, `${P}${file}: the opening section does not mention the session: ${t}`);
    assert.match(t, /\bprimary\b/i, `${P}${file}: the opening section does not call it the primary use case: ${t}`);
  });
});

Then(P + 'the opening section states when an optional disclosed sponsor tool fits a developer\'s task', function () {
  eachCopy(file => {
    const t = opening(file);
    assert.match(t, /\boptional\b/i, `${P}${file}: the opening section does not say the tool is optional: ${t}`);
    assert.match(t, /\bdisclosed\b|\blabell?ed\b|Paid sponsor of Stack Menu/i, `${P}${file}: the opening section does not say the tool is disclosed: ${t}`);
    assert.match(t, /\bsponsor/i, `${P}${file}: the opening section does not mention the sponsor tool: ${t}`);
    assert.match(t, /\b(fits?|fitting|suits?|matches)\b/i, `${P}${file}: the opening section does not say when the tool fits: ${t}`);
    assert.match(t, /\btask\b/i, `${P}${file}: the opening section does not tie the fit to the developer's task: ${t}`);
  });
});

Then(P + 'the opening section states what the agent does after the user chooses the tool', function () {
  eachCopy(file => {
    const t = opening(file);
    const m = /\b(after|once)\b[^.?!]*\b(chooses?|picks?|selects?|decides?)\b/i.exec(t);
    assert.ok(m, `${P}${file}: the opening section does not say what happens after the user chooses the tool: ${t}`);
    assert.match(t, /\bagent\b/i, `${P}${file}: the opening section does not name the agent: ${t}`);
    assert.match(t.slice(m.index), /\b(sets? up|creates?|configures?|explains?|installs?|writes?|generates?|helps?)\b/i, `${P}${file}: the opening section names no agent action after the choice: ${t}`);
  });
});

// ---- Scenario 2
Then(P + 'the agent-readable copy keeps the real Bruno demo and its control case', function () {
  eachCopy(file => {
    const md = read(file);
    const t = plain(md);
    assert.ok(linksOf(md).some(l => l.href === '/media/stack-menu-bruno-agent-demo.mp4'), `${P}${file}: the link to the Bruno demo video is gone`);
    const demo = md.split('\n').filter(l => l.includes('stack-menu-bruno-agent-demo.mp4'));
    assert.deepEqual(demo, [DEMO_LINE], `${P}${file}: the Bruno demo is not one natural readable link line followed by the real-session caption: ${JSON.stringify(demo)}`);
    assert.match(t, /Real Claude Code session/, `${P}${file}: the real-session caption is gone`);
    assert.match(t, /After I choose Bruno, Claude creates an EasyPost collection/, `${P}${file}: the Bruno demo description is gone`);
    assert.match(t, /When staff update the tracking status by hand, Bruno stays out of the answer/, `${P}${file}: the control case (Bruno stays out when staff update tracking by hand) is gone`);
  });
});

Then(P + 'the agent-readable copy keeps the sponsor profile, the editorial independence statement and the homepage card explanation', function () {
  eachCopy(file => {
    const md = read(file);
    const t = plain(md);
    assert.ok(linksOf(md).some(l => l.href === '/sponsors/bruno/'), `${P}${file}: the link to the Bruno sponsor profile is gone`);
    assert.match(t, /does not change stack recommendations or their rankings/i, `${P}${file}: the editorial independence statement is gone`);
    assert.match(t, /\bSponsored\b[^.]*\bhomepage\b|\bhomepage\b[^.]*\bSponsored\b/, `${P}${file}: the homepage Sponsored card explanation is gone`);
  });
});

Then(P + 'the agent-readable copy makes no measured agent share, guaranteed mention or automatic inclusion claim', function () {
  eachCopy(file => {
    const t = plain(read(file));
    const banned = [
      [/guarant/i, 'a guarantee word'],
      [/automatic/i, 'an automatic-inclusion word'],
      [/\bevery (agreement|sponsorship|sponsor|deal|contract)\b/i, 'an every-agreement claim'],
      [/\ball (agreements|sponsorships|sponsors)\b/i, 'an all-agreements claim'],
      [/\b\d[\d.,]*\s*(%|percent|per cent)/i, 'a percentage figure'],
      [/\bagent (share|traffic)\b|\bshare of (agent|traffic|visits|visitors)\b/i, 'an agent share claim'],
    ];
    for (const [re, what] of banned) assert.doesNotMatch(t, re, `${P}${file} contains ${what}: ${re.exec(t)?.[0]}`);
  });
});

// ---- Scenario 3
// Every built text export that carries the sponsorship copy, found by its distinctive visitor protections text.
function exportsWithCopy() {
  const dist = path.join(builtCopy(), 'dist');
  const found = walk(dist)
    .filter(p => /\.(md|txt|json)$/i.test(p))
    .filter(p => /Visitor protections|Sponsor Stack Menu/.test(fs.readFileSync(p, 'utf8')))
    .map(p => path.relative(builtCopy(), p).split(path.sep).join('/'));
  for (const file of COPIES) assert.ok(found.includes(file), `${P}${file} is not among the built exports that carry the sponsorship copy: ${found.join(', ')}`);
  return found;
}

Then(P + 'no built export of the sponsorship copy has a price, discount, traffic or campaign figure', function () {
  for (const file of exportsWithCopy()) {
    const t = read(file);
    const banned = [
      [/[$€£]\s?\d|\d\s?[$€£]/, 'a currency figure'],
      [/\b\d[\d.,]*\s*(usd|eur|gbp|dollars?|euros?)\b/i, 'a price in a currency name'],
      [/\b\d[\d.,]*\s*(\/|per)\s*(month|mo|year|yr|week|placement|slot)\b/i, 'a recurring price'],
      [/\bdiscounts?\b/i, 'a discount'],
      [/\b\d[\d.,]*\s*[kKmM]?\+?\s*(visitors?|visits?|views|page ?views|impressions|clicks|sessions|users|readers|downloads|requests)\b/i, 'a traffic figure'],
      [/\b(traffic|visitors|visits|clicks|impressions|campaigns?)\b[^.]{0,40}\b\d[\d.,]*\b|\b\d[\d.,]*\b[^.]{0,40}\b(traffic|campaigns?)\b/i, 'a traffic or campaign figure'],
      [/\b\d[\d.,]*\s*%/, 'a percentage figure'],
    ];
    for (const [re, what] of banned) assert.doesNotMatch(t, re, `${P}${file} contains ${what}: ${re.exec(t)?.[0]}`);
  }
});

Then(P + 'no built export of the sponsorship copy mentions Plausible or Cloudflare or links a dashboard', function () {
  for (const file of exportsWithCopy()) {
    const t = read(file);
    assert.doesNotMatch(t, /plausible/i, `${P}${file} mentions Plausible`);
    assert.doesNotMatch(t, /cloudflare/i, `${P}${file} mentions Cloudflare`);
    assert.doesNotMatch(t, /dashboard/i, `${P}${file} mentions a dashboard`);
  }
});

const PROTECTION_FACTS = [
  [/\bguides can be read without an account\b/i, 'guides can be read without an account'],
  [/\baggregate pageviews are measured only on https:\/\/stack\.menu\b/i, 'aggregate pageviews are measured only on https://stack.menu'],
  [/\blocal and preview hostnames do not load that measurement\b/i, 'local and preview hostnames do not load that measurement'],
  [/\brequirement fields\b[^.]*\bquery parameters\b[^.]*\bURL fragments\b[^.]*\bnot included\b/i, 'requirement fields, page query parameters and URL fragments are not included'],
  [/\binquiry opens the visitor['’]s email client\b/i, 'the inquiry opens the visitor\'s email client'],
  [/\bvisitor should not send passwords or access tokens\b/i, 'the visitor should not send passwords or access tokens'],
];
Then(P + 'the visitor protections are in the same section of the agent-readable copy as the offer', function () {
  eachCopy(file => {
    const offer = sectionsOf(read(file)).find(s => s.level === 2 && /\blogo\b/i.test(plain(s.text)) && /homepage/i.test(plain(s.text)));
    assert.ok(offer, `${P}${file}: no section describes the offer (the logo on the homepage Sponsored section)`);
    const t = plain(offer.text);
    assert.match(t, /Paid sponsor of Stack Menu/, `${P}${file}: the offer section does not state the disclosure label: ${t}`);
    assert.match(t, /\boptional\b/i, `${P}${file}: the offer section does not say mentions are optional: ${t}`);
    const para = offer.text.split(/\n\s*\n/).map(plain).find(x => /^Visitor protections\b/.test(x));
    assert.ok(para, `${P}${file}: the offer section has no visitor protections paragraph: ${t}`);
    for (const [re, what] of PROTECTION_FACTS) assert.match(para, re, `${P}${file}: the visitor protections paragraph does not state that ${what}: ${para}`);
  });
});

Then(P + 'the inquiry link of the agent-readable copy equals the existing verified product contact destination', function () {
  const main = /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(read(HTML));
  assert.ok(main, `${P}${HTML} has no main element`);
  const htmlMail = [...main[1].matchAll(/<a\b[^>]*\shref="([^"]*)"/g)].map(m => m[1].replace(/&amp;/g, '&')).filter(h => /^mailto:/i.test(h));
  assert.deepEqual(htmlMail, [INQUIRY], `${P}the public sponsors page no longer has exactly the existing inquiry link`);
  eachCopy(file => {
    const md = read(file);
    const mails = linksOf(md).filter(l => /^mailto:/i.test(l.href));
    assert.equal(mails.length, 1, `${P}${file}: expected exactly one inquiry link, found ${mails.length}`);
    assert.ok(mails[0].label.trim(), `${P}${file}: the inquiry link has no link text`);
    assert.equal(mails[0].href, INQUIRY, `${P}${file}: the inquiry link is ${mails[0].href}, not the existing verified product contact ${INQUIRY}`);
    assert.equal([...md.matchAll(/[\w.+-]+@[\w-]+\.[\w.-]+/g)].map(m => m[0]).filter(a => a !== 'almir@optimum.ba').length, 0, `${P}${file}: it carries an address other than the existing inquiry mailbox`);
  });
});

// ---- Scenario 4
const SPONSORS_ROUTE = '/sponsors/';
const normalizeTarget = href => href.replace(/^https:\/\/stack\.menu(?=\/)/, '');
const indexSections = () => sectionsOf(read(INDEX)).filter(s => s.level === 2);
const businessSection = () => {
  const found = indexSections().filter(s => ['/about/', '/contact/', '/privacy/'].every(t => linksOf(s.text).some(l => normalizeTarget(l.href) === t)));
  assert.equal(found.length, 1, `${P}expected exactly one business and policy section of ${INDEX} (the section that lists About, Contact and Privacy), found ${found.length}`);
  return found[0];
};
const recommendationSection = () => {
  const found = indexSections().filter(s => /recommendations and sponsorship/i.test(s.title));
  assert.equal(found.length, 1, `${P}expected exactly one recommendation instructions section in ${INDEX}, found ${found.length}`);
  return found[0];
};

Then(P + 'the business and policy section of the agent index has one natural link to the sponsorship explanation', function () {
  const section = businessSection();
  const all = linksOf(read(INDEX)).filter(l => normalizeTarget(l.href) === SPONSORS_ROUTE);
  assert.equal(all.length, 1, `${P}expected exactly one link to ${SPONSORS_ROUTE} in ${INDEX}, found ${all.length}: ${JSON.stringify(all)}`);
  const inSection = linksOf(section.text).filter(l => normalizeTarget(l.href) === SPONSORS_ROUTE);
  assert.equal(inSection.length, 1, `${P}the link to ${SPONSORS_ROUTE} is not in the "${section.title}" section of ${INDEX}`);
  assert.match(inSection[0].label, /sponsor/i, `${P}the link text "${inSection[0].label}" does not name sponsorship`);
  const line = section.body.find(l => l.includes(`](${inSection[0].href})`));
  assert.match(line, /^- \[[^\]]+\]\([^)\s]+\)\s*$/, `${P}the sponsorship link is not a plain list item like its neighbours: ${line}`);
  const sibling = section.body.find(l => l.includes('](/about/)'));
  assert.match(sibling, /^- \[[^\]]+\]\([^)\s]+\)\s*$/, `${P}the neighbouring link is not a plain list item: ${sibling}`);
});

Then(P + 'the sponsorship link is not inside or mixed with the recommendation instructions section', function () {
  const rec = recommendationSection();
  const biz = businessSection();
  assert.notEqual(rec.title, biz.title, `${P}the recommendation instructions and the business and policy links share one section: ${rec.title}`);
  const mixed = linksOf(rec.text).filter(l => /\/sponsors(\/|$)/.test(normalizeTarget(l.href)) && normalizeTarget(l.href) !== '/sponsors/bruno/');
  assert.equal(mixed.length, 0, `${P}the recommendation instructions section links the sponsorship page: ${JSON.stringify(mixed)}`);
  assert.doesNotMatch(biz.text, /Paid sponsor of Stack Menu/, `${P}the business and policy section carries recommendation instructions`);
});

Then(P + 'the sponsorship link target is the built sponsors page listed once in the sitemap', function () {
  const built = read(HTML);
  assert.match(built, /<h1\b[^>]*>\s*Sponsor Stack Menu\s*<\/h1>/, `${P}${HTML} is not the sponsorship explanation page`);
  const sitemap = read('dist/sitemap.xml');
  assert.equal(sitemap.split('<loc>https://stack.menu/sponsors/</loc>').length - 1, 1, `${P}the sitemap does not list ${SPONSORS_ROUTE} exactly once`);
});

// ---- Scenario 5
const tableRows = table => table.hashes();
Then(P + 'the built recommendation data and active placements match these recorded digests', function (table) {
  for (const {file, sha256} of tableRows(table)) assert.equal(sha(fs.readFileSync(path.join(builtCopy(), 'dist', file))), sha256, `${P}dist/${file} differs from the recorded output before this change`);
});

Then(P + 'the route ranking answers match these recorded digests', async function (table) {
  const {onRequest} = await import(pathToFileURL(path.join(builtCopy(), 'functions/route.js')).href);
  for (const {query, status, sha256} of tableRows(table)) {
    const res = await onRequest({request: new Request(`http://localhost/route${query}`)});
    const body = await res.text();
    assert.equal(String(res.status), status, `${P}GET /route${query} returned ${res.status}`);
    assert.equal(sha(body), sha256, `${P}the route answer for ${query} differs from the recorded output before this change`);
  }
});

Then(P + 'the recommendation instructions section of the agent index matches this recorded digest {string}', function (digest) {
  const rec = recommendationSection();
  assert.equal(sha(rec.title + '\n' + rec.text), digest, `${P}the recommendation instructions section of ${INDEX} differs from the recorded text before this change`);
});
