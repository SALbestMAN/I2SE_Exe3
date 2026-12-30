import unittest

from elevator_system.allocator import LocalAllocator, NearestAllocator
from elevator_system.generator import PATTERNS, RequestGenerator
from elevator_system.simulator import Simulator
from tests.helpers import make_building


def simulate(allocator, pattern="lunch", count=60, **building):
    building = make_building(**building)
    requests = RequestGenerator(building, pattern).generate(count, 300)
    simulator = Simulator(building, requests, allocator)
    simulator.run()
    return simulator


class TestSimulator(unittest.TestCase):
    def test_every_passenger_has_three_events_in_order(self):
        simulator = simulate(LocalAllocator(), start_floors=(0, 5, 9))
        events = {}
        for row in simulator.output.rows:
            events.setdefault(row[0], []).append(row)
        self.assertEqual(len(events), 60)
        for rows in events.values():
            assign, pickup, dropoff = rows
            self.assertEqual([r[5] for r in rows], ["ASSIGN", "PICKUP", "DROPOFF"])
            self.assertEqual(pickup[6], pickup[2])  # picked up at src
            self.assertEqual(dropoff[6], dropoff[3])  # dropped off at dst
            self.assertEqual(assign[4], dropoff[4])  # the same elevator
            self.assertLessEqual(float(assign[1]), float(pickup[1]))
            self.assertLess(float(pickup[1]), float(dropoff[1]))

    def test_total_waiting_time_matches_the_output(self):
        simulator = simulate(LocalAllocator(), start_floors=(0, 9))
        total = 0
        for row in simulator.output.rows:
            if row[5] == "ASSIGN":
                total -= float(row[1])
            elif row[5] == "DROPOFF":
                total += float(row[1])
        self.assertAlmostEqual(simulator.total_waiting_time(), total, delta=1)

    def test_same_input_gives_same_result(self):
        a = simulate(LocalAllocator(), start_floors=(0, 9))
        b = simulate(LocalAllocator(), start_floors=(0, 9))
        self.assertEqual(a.output.rows, b.output.rows)

    def test_no_requests(self):
        simulator = simulate(LocalAllocator(), count=0)
        self.assertEqual(simulator.total_waiting_time(), 0)

    def test_ours_is_better_than_nearest_in_every_pattern(self):
        for pattern in PATTERNS:
            ours = simulate(LocalAllocator(), pattern, start_floors=(0, 5, 9))
            nearest = simulate(NearestAllocator(), pattern, start_floors=(0, 5, 9))
            self.assertLess(
                ours.total_waiting_time(), nearest.total_waiting_time(), pattern
            )


if __name__ == "__main__":
    unittest.main()
