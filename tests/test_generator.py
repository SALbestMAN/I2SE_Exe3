import os
import tempfile
import unittest

from elevator_system.__main__ import load_requests
from elevator_system.generator import PATTERNS, RequestGenerator
from tests.helpers import make_building


def as_rows(requests):
    return [(r.request_id, r.time_s, r.src, r.dst) for r in requests]


class TestGenerator(unittest.TestCase):
    def setUp(self):
        self.building = make_building()

    def test_requests_are_valid(self):
        for pattern in PATTERNS:
            requests = RequestGenerator(self.building, pattern).generate(200, 600)
            times = [r.time_s for r in requests]
            self.assertEqual(len(requests), 200)
            self.assertEqual(times, sorted(times))
            for r in requests:
                self.assertNotEqual(r.src, r.dst)
                self.assertIn(r.src, self.building.floors)
                self.assertIn(r.dst, self.building.floors)

    def test_same_seed_gives_same_requests(self):
        generator = RequestGenerator(self.building)
        self.assertEqual(
            as_rows(generator.generate(50, 600)), as_rows(generator.generate(50, 600))
        )

    def test_morning_starts_mostly_at_the_lobby(self):
        requests = RequestGenerator(self.building, "morning").generate(500, 600)
        from_lobby = sum(r.src == self.building.lobby_floor for r in requests)
        self.assertGreater(from_lobby, 250)

    def test_save_and_load(self):
        generator = RequestGenerator(self.building)
        requests = generator.generate(50, 600)
        with tempfile.TemporaryDirectory() as folder:
            path = os.path.join(folder, "requests.csv")
            generator.save(path, requests)
            self.assertEqual(as_rows(load_requests(path)), as_rows(requests))


if __name__ == "__main__":
    unittest.main()
