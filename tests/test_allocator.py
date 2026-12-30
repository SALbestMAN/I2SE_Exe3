import unittest

from elevator_system.allocator import LocalAllocator, NearestAllocator
from elevator_system.models import Request
from tests.helpers import make_building


class TestAllocator(unittest.TestCase):
    def busy_and_far(self):
        """E1 is close but has 3 passengers. E2 is far but empty."""
        building = make_building(start_floors=(4, 9))
        building.elevators[0].passengers = [Request(f"P{i}", 0, 0, 9) for i in range(3)]
        return building.elevators, Request("new", 0, 5, 8)

    def test_nearest_ignores_the_passengers(self):
        elevators, request = self.busy_and_far()
        self.assertEqual(NearestAllocator().choose(request, elevators), "E1")

    def test_ours_does_not_delay_the_passengers(self):
        elevators, request = self.busy_and_far()
        self.assertEqual(LocalAllocator().choose(request, elevators), "E2")

    def test_ours_shares_a_ride_in_the_same_direction(self):
        """E1 already goes from 0 to 9, so one more passenger adds very little."""
        elevators = make_building(start_floors=(0, 9)).elevators
        elevators[0].passengers = [Request("P1", 0, 0, 9)]
        request = Request("new", 0, 0, 9)
        self.assertEqual(LocalAllocator().choose(request, elevators), "E1")

    def test_choosing_does_not_move_the_real_elevators(self):
        elevators, request = self.busy_and_far()
        LocalAllocator().choose(request, elevators)
        self.assertEqual([e.position for e in elevators], [4, 9])
        self.assertEqual([len(e.passengers) for e in elevators], [3, 0])
        self.assertEqual([len(e.waiting) for e in elevators], [0, 0])

    def test_skips_elevators_that_do_not_serve_the_floor(self):
        building = make_building(start_floors=(0, 9))
        building.elevators[0].floors = [0, 1, 2]
        request = Request("P1", 0, 0, 8)
        for allocator in (NearestAllocator(), LocalAllocator()):
            self.assertEqual(allocator.choose(request, building.elevators), "E2")

    def test_error_when_nobody_can_serve(self):
        elevators = make_building().elevators
        with self.assertRaises(ValueError):
            LocalAllocator().choose(Request("P1", 0, 0, 50), elevators)


if __name__ == "__main__":
    unittest.main()
