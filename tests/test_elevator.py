import unittest

from elevator_system.models import Request
from tests.helpers import make_building, run_elevator


class TestElevator(unittest.TestCase):
    def test_takes_passenger_to_destination(self):
        elevator = make_building().elevators[0]
        elevator.add_request(Request("P1", 0, 2, 7))
        events = run_elevator(elevator)
        self.assertEqual(events, [("PICKUP", "P1"), ("DROPOFF", "P1")])
        self.assertEqual(elevator.position, 7)

    def test_stops_on_the_way(self):
        elevator = make_building().elevators[0]
        elevator.add_request(Request("P1", 0, 0, 7))
        elevator.add_request(Request("P2", 0, 3, 5))
        self.assertEqual(
            run_elevator(elevator),
            [("PICKUP", "P1"), ("PICKUP", "P2"), ("DROPOFF", "P2"), ("DROPOFF", "P1")],
        )

    def test_other_direction_waits_for_the_way_back(self):
        elevator = make_building().elevators[0]
        elevator.add_request(Request("up", 0, 0, 7))
        elevator.add_request(Request("down", 0, 4, 1))
        self.assertEqual(
            run_elevator(elevator),
            [
                ("PICKUP", "up"),
                ("DROPOFF", "up"),
                ("PICKUP", "down"),
                ("DROPOFF", "down"),
            ],
        )

    def test_never_over_capacity(self):
        elevator = make_building(max_persons=2).elevators[0]
        for i in range(5):
            elevator.add_request(Request(f"P{i}", 0, 0, 5))
        arrived = 0
        while not elevator.is_idle():
            arrived += sum(kind == "DROPOFF" for kind, _ in elevator.step(0.1))
            self.assertLessEqual(len(elevator.passengers), 2)
        self.assertEqual(arrived, 5)

    def test_never_over_speed_limit(self):
        elevator = make_building().elevators[0]
        elevator.add_request(Request("P1", 0, 9, 0))
        while not elevator.is_idle():
            before = elevator.position
            elevator.step(0.1)
            self.assertLessEqual(abs(elevator.position - before), 1.0 * 0.1 + 1e-9)


if __name__ == "__main__":
    unittest.main()
