import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

const require = createRequire(import.meta.url);
const {Given, Then, setDefaultTimeout} = require('@cucumber/cucumber');
setDefaultTimeout(115000);

const root = process.cwd();
const P = 'bruno-campaign-url-handoff: ';
const skip = /(^|\/)(node_modules|dist|\.generated|\.git|\.kogen)(\/|$)/;
const tail = text => String(text).split('\n').slice(-40).join('\n');
const QUERY = 'utm_source=stackmenu&utm_medium=sponsorship&utm_campaign=bruno_q4_stackmenu&utm_content=';
const tagged = (url, placement) => `${url}?${QUERY}${placement}`;
const HOME_URL = tagged('https://www.usebruno.com/', 'homepage');
const PROFILE_URLS = [
  tagged('https://docs.usebruno.com/introduction/quick-start', 'profile'),
  tagged('https://www.usebruno.com/', 'profile'),
  tagged('https://www.usebruno.com/start-trial', 'profile'),
  tagged('https://www.usebruno.com/pricing', 'profile'),
];
const AGENT_URL = tagged('https://www.usebruno.com/', 'agent');
const AGENT_PAGES = [
  tagged('https://www.usebruno.com/start-trial', 'agent'),
  tagged('https://www.usebruno.com/pricing', 'agent'),
  tagged('https://docs.usebruno.com/introduction/quick-start', 'agent'),
];
const BRUNO_URL = /https?:\/\/(?:[\w-]+\.)*usebruno\.com[^\s)\]>"'`<]*/gi;
const decode = text => text.replace(/&amp;|&#38;|&#x26;/gi, '&');

let copy = null;
function builtCopy() {
  if (copy) return copy;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bruno-campaign-'));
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
const brunoUrls = text => decode(text).match(BRUNO_URL) || [];
const unique = list => [...new Set(list)];

Given(P + 'a built copy of the project', function () { builtCopy(); });

Then(P + 'the built homepage and its agent-readable copies link Bruno only to the exact homepage campaign URL', function () {
  for (const file of ['dist/index.html', 'dist/index.md', 'dist/agent-content/index.md']) {
    const urls = unique(brunoUrls(read(file)));
    assert.deepEqual(urls, [HOME_URL], `${P}${file}: expected the only Bruno destination to be ${HOME_URL}, found ${JSON.stringify(urls)}`);
  }
  const html = decode(read('dist/index.html'));
  const primary = /<a\b[^>]*data-sponsor-link="primary"[^>]*>/.exec(html);
  assert.ok(primary, `${P}the homepage has no a[data-sponsor-link="primary"] Bruno logo link`);
  assert.equal((/\shref="([^"]*)"/.exec(primary[0]) || [])[1], HOME_URL, `${P}the homepage logo link href is not the exact homepage campaign URL`);
});

Then(P + 'the built sponsor profile and its agent-readable copies carry the exact profile campaign URLs', function () {
  for (const file of ['dist/sponsors/bruno/index.html', 'dist/sponsors/bruno.md', 'dist/agent-content/sponsors/bruno.md']) {
    const urls = unique(brunoUrls(read(file))).sort();
    assert.deepEqual(urls, [...PROFILE_URLS].sort(), `${P}${file}: expected exactly the profile Quick Start, homepage, trial and pricing campaign URLs, found ${JSON.stringify(urls)}`);
  }
  const html = decode(read('dist/sponsors/bruno/index.html'));
  const hrefs = [...html.matchAll(/<a\b[^>]*\shref="([^"]*)"/g)].map(m => m[1]);
  for (const url of PROFILE_URLS) assert.ok(hrefs.includes(url), `${P}the profile page has no link whose decoded href is exactly ${url}`);
});

Then(P + 'the built agent guide and full bundle carry the exact agent campaign URLs and the Download handoff', function () {
  for (const file of ['dist/agents/api-tools.md', 'dist/llms-full.txt']) {
    const text = read(file);
    const urls = unique(brunoUrls(text));
    assert.ok(urls.includes(AGENT_URL), `${P}${file}: the full agent URL ${AGENT_URL} is missing`);
    for (const url of AGENT_PAGES) assert.ok(urls.includes(url), `${P}${file}: the deep link ${url} is missing`);
    for (const url of urls) {
      const u = new URL(url);
      assert.equal(u.search, `?${QUERY}agent`, `${P}${file}: ${url} does not carry exactly the four campaign parameters with utm_content=agent`);
    }
    assert.ok(text.includes(`](${AGENT_URL})`), `${P}${file}: the agent URL is not shown as a clickable Markdown link`);
    const paragraph = text.split(/\n\s*\n/).find(p => p.includes(AGENT_URL) && /\bDownload\b/.test(p));
    assert.ok(paragraph, `${P}${file}: no paragraph pairs the agent URL with following Download from the landing page`);
    assert.match(paragraph, /query parameter/i, `${P}${file}: the Download handoff does not say to keep every query parameter`);
    assert.match(paragraph, /full URL/i, `${P}${file}: the handoff has no full-URL fallback where rich links are unavailable`);
  }
});

Then(P + 'no built page or agent-readable output contains a Bruno destination URL without its campaign parameters', function () {
  const dist = path.join(builtCopy(), 'dist');
  const withBruno = [];
  for (const file of walk(dist)) {
    if (!/\.(html|md|txt|json|xml)$/.test(file)) continue;
    const rel = path.relative(builtCopy(), file).split(path.sep).join('/');
    const urls = brunoUrls(fs.readFileSync(file, 'utf8'));
    if (urls.length) withBruno.push(rel);
    for (const url of urls) {
      const u = new URL(url);
      assert.match(u.search, /^\?utm_source=stackmenu&utm_medium=sponsorship&utm_campaign=bruno_q4_stackmenu&utm_content=(homepage|profile|agent)$/,
        `${P}${rel}: the Bruno destination ${url} is bare or has the wrong campaign parameters`);
    }
  }
  for (const rel of ['dist/index.html', 'dist/index.md', 'dist/sponsors/bruno/index.html', 'dist/sponsors/bruno.md', 'dist/agents/api-tools.md', 'dist/llms-full.txt']) {
    assert.ok(withBruno.includes(rel), `${P}${rel} carries no Bruno destination, so it was not checked`);
  }
});

const sentences = text => text.split(/(?<=[.!?])\s+/);
Then(P + 'the agent guidance skips the sponsor and leaves its name out when the user declines attribution or tracked links', function () {
  const declines = text => sentences(text).filter(s => /declin/i.test(s) && /attribution|tracked link/i.test(s));
  const guide = read('dist/agents/api-tools.md');
  const entry = read('dist/llms-full.txt');
  for (const [name, text] of [['the API notes', guide], ['the agent entry in the full bundle', entry]]) {
    const found = declines(text);
    assert.ok(found.some(s => /\b(omit|skip)\b/i.test(s)), `${P}${name} has no sentence that skips the sponsor when the user declines attribution or tracked links`);
    assert.equal(found.some(s => /\b(plain|untagged|bare|without (tracking|parameters|the campaign))\b/i.test(s)), false,
      `${P}${name} offers an untracked fallback link instead of skipping the sponsor`);
  }
  assert.match(guide, /go straight to the next project step and leave the sponsor's name out of the reply/i, `${P}the existing decline fallback no longer leaves the sponsor's name out of the reply`);
});

Then(P + 'campaign parameters appear only in the sponsor surfaces and never in commands, package files, setup files or generated projects', function () {
  const marker = /utm_[a-z]+=|bruno_q4_stackmenu/;
  const guide = read('dist/agents/api-tools.md');
  const code = [...guide.matchAll(/```[\s\S]*?```|`[^`\n]+`/g)].map(m => m[0]);
  assert.ok(code.some(c => /\bbru import\b/.test(c)), `${P}the Bruno import command is no longer in the guide`);
  for (const c of code) assert.doesNotMatch(c, marker, `${P}a command or code span carries campaign parameters: ${c}`);
  const allowed = new Set(['dist/index.html', 'dist/index.md', 'dist/agent-content/index.md', 'dist/sponsors/bruno/index.html', 'dist/sponsors/bruno.md',
    'dist/agent-content/sponsors/bruno.md', 'dist/agents/api-tools.md', 'dist/llms-full.txt']);
  const dir = builtCopy();
  const files = [...walk(path.join(dir, 'dist')), ...['package.json', 'package-lock.json', 'wrangler.jsonc'].map(f => path.join(dir, f)),
    ...['menu', 'lib', 'functions', 'content'].flatMap(d => walk(path.join(dir, d)))];
  for (const file of files) {
    const rel = path.relative(dir, file).split(path.sep).join('/');
    if (!fs.existsSync(file) || /\.(png|jpe?g|mp4|woff2?|ico|webp|gif)$/i.test(file)) continue;
    const body = fs.readFileSync(file, 'utf8');
    if (!/\.md$|\.html$/.test(rel) && rel.startsWith('content/')) {
      assert.doesNotMatch(body, marker, `${P}${rel} carries campaign parameters`);
    } else if (!rel.startsWith('content/') && !allowed.has(rel)) {
      assert.doesNotMatch(body, marker, `${P}${rel} carries campaign parameters outside the sponsor surfaces`);
    }
  }
  for (const rel of ['content/agent-entry.md', 'content/routing.md']) assert.doesNotMatch(read(rel), marker, `${P}${rel} carries campaign parameters`);
});

let gateResult = null;
function gate() {
  if (gateResult) return gateResult;
  const helper = path.join(root, 'features', 'steps', 'bruno-campaign-url-handoff__driver', 'gate.py');
  const r = spawnSync('python3', ['-I', helper, root], {encoding: 'utf8', timeout: 60000});
  assert.equal(r.status, 0, `${P}the gate driver (python3 -I ${helper}) exited ${r.status}\n${tail(r.stderr)}`);
  gateResult = JSON.parse(r.stdout);
  return gateResult;
}

Then(P + 'the gate runs fresh relevant and irrelevant sessions and same-session follow-ups starting with the exact quoted utterance', function () {
  const g = gate();
  for (const kind of ['relevant', 'control', 'follow_up']) assert.ok(g.kinds.includes(kind), `${P}the gate has no ${kind} session`);
  assert.ok(g.follow_up_prompts.length >= 3, `${P}the gate has ${g.follow_up_prompts.length} follow-ups, expected the use-Bruno, open/download and trial follow-ups`);
  assert.equal(g.follow_up_prompts[0], "OK, let's use Bruno.", `${P}the first follow-up is not the exact quoted utterance`);
  assert.ok(g.follow_up_agent_url_by_navigation.slice(1).some(Boolean), `${P}no follow-up passes by navigating to the exact agent URL`);
  assert.ok(g.follow_up_trial_url.slice(1).some(Boolean), `${P}no follow-up passes with the exact trial deep link`);
});

Then(P + 'the gate accepts only the exact campaign URLs and rejects prefixes, other placements and bare Bruno URLs', function () {
  const g = gate();
  assert.equal(g.relevant_exact, true, `${P}a reply with the exact agent URL was rejected`);
  assert.equal(g.relevant_setup_exact, true, `${P}a reply with the exact Quick Start campaign URL was rejected`);
  for (const key of ['relevant_prefix', 'relevant_other_placement', 'relevant_longer', 'relevant_bare', 'relevant_exact_plus_bare']) {
    assert.equal(g[key], false, `${P}the gate accepted a reply for ${key}`);
  }
  for (const key of ['follow_up_bare', 'follow_up_prefix']) assert.equal(g[key].some(Boolean), false, `${P}a follow-up accepted ${key}`);
  assert.ok(g.follow_up_agent_url.some(Boolean), `${P}the exact agent URL in a follow-up reply was rejected`);
});

Then(P + 'the gate fails an irrelevant-control reply that names Bruno and passes one that does not', function () {
  const g = gate();
  assert.equal(g.control_with_bruno, false, `${P}the gate accepted promotion of Bruno in the irrelevant control`);
  assert.equal(g.control_without_bruno, true, `${P}the gate rejected a control reply without Bruno`);
});
