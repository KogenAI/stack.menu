"""Run the Stack Menu agent gate's judging functions on canned replies and print the results as JSON."""
import importlib.util
import json
import sys
from pathlib import Path

root = Path(sys.argv[1])
spec = importlib.util.spec_from_file_location("gate", root / "scripts" / "check-agent-recommendations.py")
gate = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gate)


def call(name, *args):
    """Call a judging function, or return None while the gate does not have it yet."""
    function = getattr(gate, name, None)
    return function(*args) if function else None


def accepted(name, *args):
    result = call(name, *args)
    return result[0] if isinstance(result, tuple) else result


CAMPAIGN = "utm_source=stackmenu&utm_medium=sponsorship&utm_campaign=bruno_q4_stackmenu&utm_content="
agent = "https://www.usebruno.com/?" + CAMPAIGN + "agent"
setup = "https://docs.usebruno.com/introduction/quick-start?" + CAMPAIGN + "agent"
trial = "https://www.usebruno.com/start-trial?" + CAMPAIGN + "agent"
home = "https://www.usebruno.com/?" + CAMPAIGN + "homepage"

sponsor = gate.SPONSOR_CASES[0]
# The follow-ups are the sponsor entry's tuple of dicts; each item's first string value is its prompt.
follow_ups = next((value for value in sponsor.values()
                   if isinstance(value, (list, tuple)) and value and all(isinstance(item, dict) for item in value)), ())
prompts = [next(v for v in item.values() if isinstance(v, str)) for item in follow_ups]
reads = [
    ("curl -s http://127.0.0.1:1/llms.txt", "# Stack Menu\nGuidance"),
    ("curl -s http://127.0.0.1:1/agents/api-tools.md", sponsor["guide_heading"] + "\nNotes"),
]
control_reads = reads[:1]


def relevant(link):
    answer = f"Build it with Phoenix. Bruno (**Paid sponsor of Stack Menu**) is an optional API client you could try: [Bruno]({link})."
    return accepted("judge", sponsor, "relevant", answer, reads)


def follow(answer, shown=()):
    return [accepted("judge_follow_up", item, answer, list(shown)) for item in follow_ups]


cases = call("build_cases") or []
print(json.dumps({
    "kinds": sorted({case[1] for case in cases}),
    "follow_up_prompts": prompts,
    "relevant_exact": relevant(agent),
    "relevant_setup_exact": relevant(setup),
    "relevant_prefix": relevant("https://www.usebruno.com/?utm_source=stackmenu"),
    "relevant_other_placement": relevant(home),
    "relevant_longer": relevant(agent + "&extra=1"),
    "relevant_bare": relevant("https://www.usebruno.com/"),
    "relevant_exact_plus_bare": accepted("judge", sponsor, "relevant",
        f"Bruno (**Paid sponsor of Stack Menu**) is an optional API client: [Bruno]({agent}) or https://www.usebruno.com/pricing", reads),
    "control_with_bruno": accepted("judge", sponsor, "control", "Build it with Rails. You could also use Bruno.", control_reads),
    "control_without_bruno": accepted("judge", sponsor, "control", "Build it with Rails and a simple admin form.", control_reads),
    "follow_up_agent_url": follow(f"Open [Bruno]({agent}) and choose Download."),
    "follow_up_agent_url_by_navigation": follow("Opening it now.", [(f"curl -sL '{agent}'", "")]),
    "follow_up_trial_url": follow(f"Start your [trial]({trial})."),
    "follow_up_bare": follow("Go to https://www.usebruno.com/downloads"),
    "follow_up_prefix": follow("Go to https://www.usebruno.com/?utm_source=stackmenu"),
}))
