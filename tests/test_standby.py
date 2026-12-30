import unittest

from elevator_system.allocator import ClosestCarAllocator, LocalAllocator
from elevator_system.generator import RequestGenerator
from elevator_system.models import Request
from elevator_system.simulator import Simulator
from elevator_system.standby import PatternStandby, SpreadStandby
from tests.helpers import make_building, run_elevator


def wait_idle(standby, elevators, seconds=60):
    for step in range(seconds * 10):
        standby.update(step * 0.1, elevators)
        for elevator in elevators:
            elevator.step(0.1)


class TestStandby(unittest.TestCase):
    def test_empty_elevator_goes_to_the_busy_floor(self):
        for standby in (PatternStandby(), SpreadStandby()):
            elevators = make_building(start_floors=(9,)).elevators
            for i in range(20):
                standby.record(Request(f"P{i}", 0, 0, 5))
            wait_idle(standby, elevators)
            self.assertEqual(elevators[0].position, 0)

    def test_paper_sends_both_to_one_floor_and_ours_spreads(self):
        positions = {}
        for standby in (PatternStandby(), SpreadStandby()):
            elevators = make_building(start_floors=(4, 5)).elevators
            for i in range(20):  # calls from both ends of the building
                standby.record(Request(f"P{i}", 0, 0 if i % 5 else 9, 5))
            wait_idle(standby, elevators)
            positions[type(standby)] = sorted(e.position for e in elevators)
        self.assertEqual(positions[PatternStandby], [0, 0])
        self.assertEqual(positions[SpreadStandby], [0, 9])

    def test_new_passenger_interrupts_the_empty_ride(self):
        elevator = make_building(start_floors=(0,)).elevators[0]
        elevator.standby_floor = 9
        while elevator.position < 4.5:
            elevator.step(0.1)
        elevator.add_request(Request("P1", 0, 2, 6))  # behind the elevator
        elevator.standby_floor = None
        self.assertEqual(run_elevator(elevator), [("PICKUP", "P1"), ("DROPOFF", "P1")])

    def test_everybody_arrives_with_standby(self):
        for allocator in (LocalAllocator(), ClosestCarAllocator()):
            for standby in (PatternStandby(), SpreadStandby()):
                building = make_building(start_floors=(0, 5, 9))
                requests = RequestGenerator(building).generate(60, 1800)
                simulator = Simulator(building, requests, allocator, standby)
                simulator.run()
                self.assertEqual(len(simulator.waiting_times), 60)


class TestClosestCar(unittest.TestCase):
    def test_prefers_an_idle_elevator(self):
        elevators = make_building(start_floors=(4, 9)).elevators
        elevators[0].passengers = [Request("P0", 0, 0, 9)]
        self.assertEqual(
            ClosestCarAllocator().choose(Request("P1", 0, 5, 8), elevators), "E2"
        )


if __name__ == "__main__":
    unittest.main()
