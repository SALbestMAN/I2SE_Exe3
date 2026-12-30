import unittest

from elevator_system.generator import PATTERNS, RequestGenerator
from elevator_system.models import Request
from elevator_system.simulator import Simulator
from elevator_system.traffic_ai import AiAllocator, TrafficModel

from .helpers import make_building


class TestTrafficAi(unittest.TestCase):
    def setUp(self):
        self.model = TrafficModel.from_file()

    def test_recognizes_every_pattern(self):
        for pattern in PATTERNS:
            building = make_building(start_floors=(0, 5))
            building.seed = 77  # not used for training
            allocator = AiAllocator()
            requests = RequestGenerator(building, pattern).generate(40, 170)
            Simulator(building, requests, allocator).run()
            self.assertEqual(allocator.traffic_now()[0], pattern)

    def test_chances_add_up_to_one(self):
        chances = self.model.pattern_chances(["from_lobby", "other", "from_lobby"])
        self.assertAlmostEqual(sum(chances.values()), 1)

    def test_more_calls_give_a_higher_weight(self):
        kinds = ["from_lobby"] * 10
        self.assertGreater(
            self.model.busy_weight(kinds, 7), self.model.busy_weight(kinds, 1)
        )

    def test_old_calls_are_forgotten(self):
        building = make_building()
        allocator = AiAllocator()
        allocator.choose(Request("P1", 0, 0, 5), building.elevators)
        allocator.choose(Request("P2", 1000, 5, 0), building.elevators)
        self.assertEqual(allocator.calls, [(1000, "to_lobby")])

    def test_everybody_arrives(self):
        building = make_building(start_floors=(0, 5))
        requests = RequestGenerator(building, "lunch").generate(80, 200)
        simulator = Simulator(building, requests, AiAllocator())
        simulator.run()
        self.assertEqual(len(simulator.waiting_times), 80)


if __name__ == "__main__":
    unittest.main()
