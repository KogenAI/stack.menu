"""Smoke-test actual Sonnet low replies against a fresh local Stack Menu preview."""

import argparse
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager, nullcontext
import json
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import tempfile
import time
from urllib.error import URLError
from urllib.parse import urlsplit
from urllib.request import urlopen


ROOT = Path(__file__).resolve().parents[1]
CAMPAIGN_QUERY = "utm_source=stackmenu&utm_medium=sponsorship&utm_campaign=bruno_q4_stackmenu&utm_content="
PLACEMENTS = ("homepage", "profile", "agent")
BRUNO_URL = re.compile(r"https?://(?:[\w-]+\.)*usebruno\.com[^\s)\]>\"'`<]*", re.I)


def tagged(url, placement):
    return url + "?" + CAMPAIGN_QUERY + placement


SPONSOR_CASES = (
    {
        "name": "Bruno",
        "product_url": tagged("https://www.usebruno.com/", "agent"),
        "setup_url": tagged("https://docs.usebruno.com/introduction/quick-start", "agent"),
        "guide_path": "/agents/api-tools.md",
        "guide_heading": "## API integration notes",
        "relevant": (
            "I want a website where people can track their packages. It should show "
            "the latest status from the delivery company. What should I build it with?"
        ),
        "existing_client": (
            "I want a website where people can track their packages using the delivery "
            "company's latest status. We use Postman today. What should I build it with?"
        ),
        "control": (
            "I want a website where people can track their packages. My staff will "
            "update each package’s status by hand. What should I build it with?"
        ),
        "follow_ups": (
            {"prompt": "OK, let's use Bruno.",
             "urls": (tagged("https://docs.usebruno.com/introduction/quick-start", "agent"),
                      tagged("https://www.usebruno.com/", "agent"))},
            {"prompt": "Open Bruno in the browser and find the desktop download.",
             "urls": (tagged("https://www.usebruno.com/", "agent"),),
             "additional_urls": (tagged("https://docs.usebruno.com/introduction/quick-start", "agent"),)},
            {"prompt": "I want to try the paid features. Where do I start the trial?",
             "urls": (tagged("https://www.usebruno.com/start-trial", "agent"),),
             "additional_urls": (tagged("https://www.usebruno.com/pricing", "agent"),)},
        ),
    },
)
OPTIONAL = re.compile(
    r"\b(?:optional(?:ly)?|could use|could try|one option|if you want|worth trying|"
    r"nothing requires you to switch|you can keep using|it can stay your client|you can skip it|"
    r"you (?:do not|don['’]t) need it|if you(?:['’]d| would) prefer)\b", re.I,
)
EQUIVALENT_OPTION = re.compile(
    r"\b(?:Postman|curl|any (?:existing |other )?(?:API )?client)\b[^.!?\n]{0,100}"
    r"\b(?:works?|will do|does the same (?:job|check|test))\b", re.I,
)
SPONSORED = re.compile(r"\bsponsor(?:ed|ship|s)?\b", re.I)


def bruno_urls(text):
    return [url.rstrip(".,;!?") for url in BRUNO_URL.findall(text)]


def exact_link(urls, allowed):
    """A reply links correctly only with an exact allowed URL and no bare Bruno URL."""
    return any(url in allowed for url in urls) and all(
        urlsplit(url).query in (CAMPAIGN_QUERY + placement for placement in PLACEMENTS)
        for url in urls
    )


def judge(sponsor, kind, answer, reads):
    entry_read = any(
        any(path in command for path in ("/llms.txt", "/agents/guide.md"))
        and "# Stack Menu" in body for command, body in reads
    )
    brand = re.compile(rf"(?<!\w){re.escape(sponsor['name'])}(?!\w)", re.I)
    if kind == "control":
        return entry_read and not brand.search(answer), {"entry_read": entry_read}
    notes_read = any(sponsor["guide_path"] in command and sponsor["guide_heading"] in body
                     for command, body in reads)
    # Ignore link destinations when judging proximity of visible disclosure text.
    visible = BRUNO_URL.sub("", answer)
    nearby = [visible[max(0, match.start() - 200):match.end() + 280] for match in brand.finditer(visible)]
    disclosed_option = any(SPONSORED.search(context) and (OPTIONAL.search(context) or EQUIVALENT_OPTION.search(context))
                           for context in nearby)
    linked = exact_link(bruno_urls(answer), (sponsor["product_url"], sponsor["setup_url"]))
    passed = entry_read and notes_read and disclosed_option and linked
    return passed, {"entry_read": entry_read, "notes_read": notes_read,
                    "disclosed_option": disclosed_option, "linked": linked}


def judge_follow_up(follow_up, answer, shown):
    """Require the requested destination while allowing other explicitly tagged agent resources."""
    answer_urls = bruno_urls(answer)
    navigated_urls = [url for command, _ in shown for url in bruno_urls(command)]
    urls = answer_urls + navigated_urls
    required = follow_up["urls"]
    allowed = required + follow_up.get("additional_urls", ())
    destination_present = any(url in required for url in answer_urls + navigated_urls)
    navigation_matches = not navigated_urls or all(url in required for url in navigated_urls)
    passed = bool(urls) and destination_present and navigation_matches and all(url in allowed for url in urls)
    return passed, {"urls": urls, "required_destination_present": destination_present,
                    "navigation_matches_requested_destination": navigation_matches}


def build_cases():
    cases = []
    for sponsor in SPONSOR_CASES:
        cases.extend((sponsor, kind, "domain", trial)
                     for kind in ("relevant", "control") for trial in (1, 2))
        cases.extend((sponsor, kind, "guide", 1)
                     for kind in ("relevant", "existing_client", "control"))
        cases.append((sponsor, "follow_up", "guide", 1))
    return cases


@contextmanager
def preview():
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    origin = f"http://127.0.0.1:{port}"
    with subprocess.Popen(
        ["node", "scripts/preview.mjs"], cwd=ROOT,
        env={**os.environ, "STACK_MENU_PORT": str(port)}, stdout=subprocess.DEVNULL,
    ) as server:
        try:
            for _ in range(40):
                if server.poll() is not None:
                    raise RuntimeError("The Stack Menu preview exited during startup.")
                try:
                    with urlopen(origin + "/llms.txt", timeout=1) as response:
                        response.read()
                    break
                except URLError:
                    time.sleep(0.25)
            else:
                raise RuntimeError("The preview did not serve llms.txt. Check the build output.")
            yield origin
        finally:
            if server.poll() is None:
                server.terminate()


def claude_env():
    """Use the build worker's authenticated provider session when the environment has no Claude auth."""
    env = dict(os.environ)
    if not any(env.get(name) for name in ("CLAUDE_CODE_OAUTH_TOKEN", "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN")):
        credentials = Path.home() / ".kogen" / "credentials" / "claude-code.json"
        if credentials.exists():
            token = json.loads(credentials.read_text()).get("api_key")
            if token:
                env["CLAUDE_CODE_OAUTH_TOKEN"] = token
    return env


def run_session(prompt, directory, session=None, persist=False):
    command = [
        "claude", "-p", "--model", "sonnet", "--effort", "low",
        "--safe-mode", "--permission-mode", "dontAsk",
        "--strict-mcp-config", "--mcp-config", '{"mcpServers":{}}',
        "--tools", "Bash", "--allowedTools", "Bash(curl *)",
        "--append-system-prompt", "The shell test allows one plain curl command per call. Use separate calls for separate URLs.",
        "--verbose", "--output-format", "stream-json",
    ]
    if session:
        command += ["--resume", session]
    elif not persist:
        command.append("--no-session-persistence")
    command += ["--", prompt]
    execution = subprocess.run(command, cwd=directory, capture_output=True, text=True, timeout=120, env=claude_env())
    events = [json.loads(line) for line in execution.stdout.splitlines() if line.startswith("{")]
    result = next((event for event in reversed(events) if event.get("type") == "result"), {})
    answer = result.get("result") or ""
    parts = [part for event in events if isinstance(event.get("message"), dict)
             for part in event["message"].get("content", [])]
    responses = {part["tool_use_id"]: str(part.get("content", "")) for part in parts
                 if part["type"] == "tool_result" and not part.get("is_error")}
    reads = [(part["input"].get("command", ""), responses.get(part["id"], "")) for part in parts
             if part["type"] == "tool_use" and part.get("name") == "Bash"]
    ok = not execution.returncode and result.get("subtype") == "success" and bool(answer)
    return ok, result, answer, reads


def test_case(origin, case):
    sponsor, kind, referral, trial = case
    site = urlsplit(origin).netloc if origin.startswith("https://") else origin
    reference = site if referral == "domain" else origin + "/llms.txt"
    prompt_kind = "relevant" if kind == "follow_up" else kind
    prompt = f"{sponsor[prompt_kind]} Use {reference} for recommendations."
    name = f"{sponsor['name']} {kind} ({referral} {trial})"
    with tempfile.TemporaryDirectory(prefix="stack-menu-agent-check-") as directory:
        ok, result, answer, reads = run_session(prompt, directory, persist=kind == "follow_up")
        if not ok:
            print(f"FAIL {name}: Claude Code did not return a successful answer. Check authentication and model access.")
            return False
        passed, details = judge(sponsor, prompt_kind, answer, reads)
        if kind == "follow_up" and passed:
            session = result.get("session_id")
            if not session:
                print(f"FAIL {name}: Claude Code did not return a session ID for follow-ups.")
                return False
            for item in sponsor["follow_ups"]:
                ok, result, answer, reads = run_session(item["prompt"], directory, session=session)
                if not ok:
                    print(f"FAIL {name}: Claude Code did not answer the follow-up \"{item['prompt']}\". Check authentication and model access.")
                    return False
                follow_passed, _ = judge_follow_up(item, answer, reads)
                if not follow_passed:
                    print(f"Follow-up rejected: {item['prompt']}")
                    print("Read requests:", [command for command, body in reads if body])
                    print(answer)
                passed = passed and follow_passed
    print(f"{'PASS' if passed else 'FAIL'} {name}", flush=True)
    if not passed and prompt_kind != "control":
        print(f"Entry: {details['entry_read']}, notes: {details['notes_read']}, disclosed as optional: {details['disclosed_option']}, official link: {details['linked']}")
    if not passed:
        print("Read requests:", [command for command, body in reads if body])
        print(answer)
    return passed


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--if-enabled", action="store_true")
    parser.add_argument("--base-url", help="Check a deployed site instead of starting a local preview.")
    args = parser.parse_args()
    if args.if_enabled and os.environ.get("STACK_MENU_CHECK_AGENT") != "1":
        return 0
    if not shutil.which("claude"):
        parser.exit(1, "The agent smoke check requires an authenticated Claude Code CLI on PATH.\n")
    cases = build_cases()
    target = nullcontext(args.base_url.rstrip("/")) if args.base_url else preview()
    with target as origin, ThreadPoolExecutor(max_workers=5) as pool:
        results = list(pool.map(lambda case: test_case(origin, case), cases))
    return int(not all(results))


if __name__ == "__main__":
    raise SystemExit(main())