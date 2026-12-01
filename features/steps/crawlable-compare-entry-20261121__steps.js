import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { Given, Then } = require('@cucumber/cucumber');
const SLUG = 'crawlable-compare-entry-20261121';
const P = `${SLUG}: `;
const driver = `features/steps/${SLUG}__driver/check.py`;
const dimensions = { desktop: ['1440', '900'], mobile: ['390', '844'] };
let build;

function command(executable, args, timeout) {
  try {
    return execFileSync(executable, args, { encoding: 'utf8', timeout });
  } catch (error) {
    throw new Error(`${executable} ${args.join(' ')} failed: ${error.stderr || error.message}\n${error.stdout || ''}`);
  }
}

Given(P + 'a fresh production build', { timeout: 65000 }, function () {
  build ??= command('npm', ['run', 'build'], 60000);
});

Then(P + 'at {word} width the homepage library link leads to exactly one ordinary visible Compare stacks link to {string} above the first stack group before scripts and with scripts enabled', { timeout: 95000 }, function (viewport, href) {
  assert.equal(href, '/compare/');
  this.attach(command('python3', ['-I', driver, 'entry', ...dimensions[viewport]], 90000), 'text/plain');
});

Then(P + 'at {word} width the switch and tray keep the zero, two and three selection behavior and follow the same preselected compare URLs', { timeout: 95000 }, function (viewport) {
  this.attach(command('python3', ['-I', driver, 'selection', ...dimensions[viewport]], 90000), 'text/plain');
});

Then(P + 'the built compare page canonical and the single sitemap entry are {string}', { timeout: 35000 }, function (canonical) {
  assert.equal(canonical, 'https://stack.menu/compare/');
  this.attach(command('python3', ['-I', driver, 'metadata'], 30000), 'text/plain');
});

