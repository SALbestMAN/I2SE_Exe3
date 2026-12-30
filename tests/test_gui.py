import unittest

from elevator_system.generator import PATTERNS
from elevator_system.gui import run_simulation


class TestGuiData(unittest.TestCase):
    def test_normal_run_has_no_extra_panels(self):
        data = run_simulation()
        self.assertIsNone(data["ai"])
        self.assertIsNone(data["sensors"])

    def test_ai_has_a_thought_for_every_call(self):
        data = run_simulation(method="ai")
        self.assertEqual(len(data["ai"]), len(data["people"]))
        self.assertEqual(data["ai"][-1][1], "morning")

    def test_broken_elevator_appears_in_the_alerts(self):
        data = run_simulation(sensors=True, worn="B")
        stopped = [car for _, car, problem, _ in data["sensors"]["alerts"]
                   if problem == "VIBRATION_DANGER"]
        self.assertEqual(stopped, [1])      # elevator B
        self.assertEqual(len(data["sensors"]["readings"]), 3)

    def test_every_time_of_the_day_has_its_traffic(self):
        for pattern in PATTERNS:
            data = run_simulation(method="ai", pattern=pattern)
            self.assertEqual(data["ai"][-1][1], pattern)


if __name__ == "__main__":
    unittest.main()
