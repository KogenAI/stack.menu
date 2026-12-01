import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("gate", Path(__file__).resolve().parents[2] / "scripts/check-agent-recommendations.py")
gate = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gate)


class AgentGateTests(unittest.TestCase):
    def test_follow_up_rejects_mixed_navigation_and_presented_urls(self):
        item = gate.SPONSOR_CASES[0]["follow_ups"][1]
        good = item["urls"][0]
        bad = "https://www.usebruno.com/downloads"
        self.assertTrue(gate.judge_follow_up(item, f"Open {good}.", [])[0])
        self.assertFalse(gate.judge_follow_up(item, f"Open {good}", [(f"curl '{bad}'", "")])[0])
        self.assertFalse(gate.judge_follow_up(item, f"Open {bad}", [(f"curl '{good}'", "")])[0])
        self.assertFalse(gate.judge_follow_up(item, "", [])[0])

    def test_missing_session_id_does_not_start_fresh_follow_up(self):
        sponsor = gate.SPONSOR_CASES[0]
        reads = [("curl /llms.txt", "# Stack Menu"), ("curl /agents/api-tools.md", sponsor["guide_heading"])]
        answer = f"Bruno is an optional paid sponsor: {sponsor['product_url']}"
        with patch.object(gate, "run_session", return_value=(True, {}, answer, reads)) as run:
            self.assertFalse(gate.test_case("http://localhost", (sponsor, "follow_up", "guide", 1)))
            self.assertEqual(run.call_count, 1)


if __name__ == "__main__":
    unittest.main()
