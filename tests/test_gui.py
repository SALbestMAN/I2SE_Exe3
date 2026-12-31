import unittest

from elevator_system.generator import PATTERNS
from elevator_system.gui import read_events, run_simulation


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

    def test_an_event_does_not_change_the_past(self):
        before = run_simulation()
        for text in ("earthquake:150", "fire:150", "break:150:B"):
            after = run_simulation(events=read_events(text))
            for old, new in zip(before["frames"], after["frames"]):
                self.assertEqual(old[:750], new[:750])  # 150 s, 5 frames per second

    def test_bad_events_are_refused(self):
        for text in ("storm:10", "fire:-5", "fire:now", "break:10"):
            with self.assertRaises(ValueError):
                read_events(text)

    def test_a_day_has_24_hours_and_every_traffic(self):
        data = run_simulation(method="ai", day=1)
        self.assertEqual({thought[1] for thought in data["ai"]}, set(PATTERNS))
        calls = [p["call"] for p in data["people"]]
        self.assertLess(min(calls), 360)  # somebody calls before 06:00
        self.assertGreater(max(calls), 1320)  # and after 22:00
        self.assertNotEqual(data["people"], run_simulation(method="ai", day=2)["people"])

    def test_the_fire_can_be_on_every_floor(self):
        for floor in (1, 5, 11):
            events = read_events(f"fire:100:{floor}")
            data = run_simulation(day=1, events=events)
            self.assertEqual(data["emergencies"][0]["floor"], floor)


if __name__ == "__main__":
    unittest.main()
