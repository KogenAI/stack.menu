import {test} from 'node:test';
import {match} from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';

test('agent gate rejects incorrect follow-up destinations and missing sessions', () => {
  execFileSync('python3', ['-m', 'unittest', 'discover', '-s', 'tests/unit', '-p', 'test_agent_gate.py'], {stdio: 'pipe'});
});

test('the workflow documents exact campaign URLs, same-session follow-ups and placement-only attribution', () => {
  const workflow = readFileSync('docs/website-workflow.md', 'utf8');
  match(workflow, /exact agent campaign URL.*three follow-ups.*try the paid features/);
  match(workflow, /Campaign tags identify the placement that supplied a visit[.] They do not identify visitors or measure trial signups or installs[.]/);
});
