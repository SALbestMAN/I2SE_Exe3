import unittest

from elevator_system.allocator import LocalAllocator
from elevator_system.emergency import EMERGENCIES, Earthquake, Fire, Tornado, Tsunami
from elevator_system.models import Request
from elevator_system.sensors import ControlCenter, RepairTeam
from elevator_system.simulator import Simulator

from .helpers import make_building


class TestRecall(unittest.TestCase):
    """The elevator itself: it goes to a floor and lets everybody out."""

    def setUp(self):
        self.elevator = make_building().elevators[0]
        self.elevator.add_request(Request("P1", 0, 0, 9))
        while self.elevator.position < 2.3:  # P1 is inside, on the way up
            self.elevator.step(0.1)
        self.elevator.add_request(Request("P2", 0, 7, 9))

    def recall(self, floor):
        left = self.elevator.recall(floor)
        events = []
        while not self.elevator.is_recalled():
            events += self.elevator.step(0.1)
        return [r.request_id for r in left], [(k, r.request_id) for k, r in events]

    def test_closest_floor(self):
        floor = self.elevator.closest_stop()
        self.assertEqual(floor, 3)
        left, events = self.recall(floor)
        self.assertEqual(self.elevator.position, 3)
        self.assertEqual(left, ["P2"])
        self.assertEqual(events, [("EVACUATED", "P1")])

    def test_a_floor_behind_the_elevator(self):
        self.recall(0)
        self.assertEqual(self.elevator.position, 0)
        self.assertEqual(self.elevator.passengers, [])

    def test_it_works_again_after_release(self):
        self.recall(0)
        self.elevator.release()
        self.elevator.add_request(Request("P3", 0, 4, 1))
        while not self.elevator.is_idle():
            self.elevator.step(0.1)
        self.assertEqual(self.elevator.position, 1)


class TestEmergencies(unittest.TestCase):
    def run_with(self, Kind):
        building = make_building(start_floors=(0, 5))
        requests = [Request(f"P{i}", i * 6, i % 9, 9) for i in range(50)]
        self.emergency = Kind(building, 100)
        self.simulator = Simulator(
            building, requests, LocalAllocator(), emergencies=[self.emergency]
        )
        return building

    def test_nobody_is_lost(self):
        for Kind in EMERGENCIES.values():
            self.run_with(Kind)
            self.simulator.run()
            arrived = set(self.simulator.waiting_times)
            left = {row[0].request_id for row in self.emergency.evacuated}
            self.assertEqual(len(arrived) + len(left), 50)
            self.assertFalse(arrived & left)
            self.assertTrue(left)

    def test_earthquake_nobody_rides(self):
        building = self.run_with(Earthquake)
        while self.simulator.time_s < 130:
            self.simulator.step()
        for elevator in building.elevators:
            self.assertTrue(elevator.is_recalled())
            self.assertEqual(elevator.position, int(elevator.position))

    def test_fire_elevators_go_to_the_lobby(self):
        building = self.run_with(Fire)
        while self.simulator.time_s < 124:
            self.simulator.step()
        self.assertEqual([e.position for e in building.elevators], [0, 0])

    def test_tornado_down_and_tsunami_up(self):
        for Kind, floor in ((Tornado, 0), (Tsunami, 6)):
            building = self.run_with(Kind)
            while self.simulator.time_s < 130:
                self.simulator.step()
            self.assertEqual([e.position for e in building.elevators], [floor] * 2)

    def test_our_building_falls_only_when_it_is_empty(self):
        building = self.run_with(lambda b, s: Earthquake(b, s, falls=True))
        while self.simulator.time_s < self.emergency.fall_s:
            self.simulator.step()
        self.assertEqual([e.passengers for e in building.elevators], [[], []])
        last = max(row[1] for row in self.emergency.evacuated if row[1] < 122)
        stairs_s = Earthquake.STAIRS_S * len(building.floors)
        self.assertLess(last + stairs_s, self.emergency.fall_s)
        self.assertLess(self.emergency.fall_s, 100 + Earthquake.WARNING_S + Earthquake.DANGER_S)
        self.simulator.run()
        rebuilt_s = self.emergency.fall_s + Earthquake.REBUILD_S
        self.assertGreater(self.emergency.end_s, rebuilt_s)

    def test_two_emergencies_at_the_same_time(self):
        building = self.run_with(Earthquake)
        second = Tsunami(building, 130)
        self.simulator.emergencies.append(second)
        for _ in range(8000):
            if self.simulator.is_finished():
                break
            self.simulator.step()
        self.assertEqual([self.emergency.state, second.state], ["over", "over"])

    def test_firefighters_stop_below_the_fire(self):
        self.run_with(Fire)
        while self.emergency.up_s is None:
            self.simulator.step()
        self.assertEqual(self.emergency.team_elevator.position, self.emergency.floor - 1)
        self.simulator.run()
        times = [self.emergency.enter_s, self.emergency.up_s, self.emergency.out_s]
        times += [self.emergency.down_s, self.emergency.end_s]
        self.assertEqual(times, sorted(times))


class TestRepair(unittest.TestCase):
    def test_broken_elevator_works_again(self):
        building = make_building(start_floors=(0, 5))
        requests = [Request(f"P{i}", i * 6, i % 9, 9) for i in range(80)]
        control = ControlCenter(building, team=RepairTeam(0), start_s=60)
        control.breakdowns = [(60, "E1")]
        simulator = Simulator(building, requests, LocalAllocator(), control=control)
        simulator.run()
        problems = [a[2] for a in control.alerts if a[1] == "E1"]
        self.assertIn("VIBRATION_DANGER", problems)
        self.assertIn("REPAIRED", problems)
        self.assertTrue(building.elevators[0].in_service)
        self.assertEqual(building.elevators[0].max_speed, 1.0)
        self.assertEqual(len(simulator.waiting_times), 80)


if __name__ == "__main__":
    unittest.main()
