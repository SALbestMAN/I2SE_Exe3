import unittest

from elevator_system.allocator import LocalAllocator
from elevator_system.models import Request
from elevator_system.sensors import ControlCenter, Reading
from elevator_system.simulator import Simulator

from .helpers import make_building, run_elevator


def quiet_sensors(building):
    """Sensors without random blocked doors."""
    control = ControlCenter(building)
    for e in building.elevators:
        e.sensors.is_door_blocked = lambda: False
    return control


class TestDoorAndWeight(unittest.TestCase):
    def test_blocked_door_opens_again(self):
        building = make_building()
        quiet_sensors(building)
        elevator = building.elevators[0]
        answers = [True, False, False]  # only the first closing is blocked
        elevator.sensors.is_door_blocked = lambda: answers.pop(0)
        elevator.add_request(Request("P1", 0, 0, 3))
        self.assertEqual(
            [kind for kind, _ in _run(elevator)], ["PICKUP", "DOOR_BLOCKED", "DROPOFF"]
        )

    def test_heavy_passenger_waits_for_the_next_ride(self):
        building = make_building()
        quiet_sensors(building)
        elevator = building.elevators[0]
        elevator.max_weight_kg = 150
        elevator.sensors.weight_of = lambda passengers: 100 * len(passengers)
        elevator.add_request(Request("P1", 0, 0, 3))
        elevator.add_request(Request("P2", 0, 0, 3))
        self.assertEqual(
            run_elevator(elevator),
            [
                ("PICKUP", "P1"),
                ("OVERLOAD", "P2"),
                ("DROPOFF", "P1"),
                ("PICKUP", "P2"),
                ("DROPOFF", "P2"),
            ],
        )


class TestControlCenter(unittest.TestCase):
    def setUp(self):
        self.building = make_building(start_floors=(0, 5))
        self.control = quiet_sensors(self.building)
        self.elevator = self.building.elevators[0]

    def send(self, times=1, speed=1.0, vibration=20.0, position=3.0):
        for time_s in range(times):
            reading = Reading(time_s, "E1", position, speed, 0, vibration, "closed")
            self.control.check(reading, self.elevator)

    def problems(self):
        return [alert[2] for alert in self.control.alerts]

    def test_normal_readings_give_no_alert(self):
        self.send(times=50)
        self.assertEqual(self.problems(), [])

    def test_one_strange_reading_is_not_a_problem(self):
        self.send(times=20)
        self.send(vibration=90)
        self.assertEqual(self.problems(), [])

    def test_vibration_first_slows_the_elevator(self):
        self.send(times=20, vibration=50)
        self.control.update(0)
        self.assertEqual(self.problems(), ["VIBRATION_WARNING"])
        self.assertEqual(self.elevator.max_speed, 0.5)
        self.assertTrue(self.elevator.in_service)

    def test_dangerous_elevator_gets_no_new_passengers(self):
        self.send(times=20, vibration=90)
        self.assertEqual(self.problems(), ["VIBRATION_DANGER"])
        request = Request("P1", 0, 0, 3)  # E1 is much closer
        self.assertEqual(
            LocalAllocator().choose(request, self.building.elevators), "E2"
        )

    def test_too_fast_means_emergency_brake(self):
        self.elevator.speed = 1.0
        self.send(speed=1.5)
        self.assertEqual(self.problems(), ["OVERSPEED"])
        self.assertEqual(self.elevator.speed, 0)
        self.assertFalse(self.elevator.in_service)

    def test_wrong_position(self):
        self.send(position=12)
        self.assertEqual(self.problems(), ["WRONG_POSITION"])

    def test_the_last_elevator_keeps_working(self):
        self.building.elevators[1].in_service = False
        self.send(times=30, vibration=90)
        self.assertTrue(self.elevator.in_service)
        self.assertEqual(self.problems(), ["VIBRATION_DANGER"])


class TestWholeSimulation(unittest.TestCase):
    def test_everybody_arrives_with_a_worn_elevator(self):
        building = make_building(start_floors=(0, 5))
        requests = [Request(f"P{i}", i * 6, i % 9, 9) for i in range(100)]
        control = ControlCenter(building, worn_id="E1")
        simulator = Simulator(building, requests, LocalAllocator(), control=control)
        simulator.run()
        self.assertEqual(len(simulator.waiting_times), 100)
        self.assertFalse(building.elevators[0].in_service)
        self.assertTrue(building.elevators[1].in_service)


def _run(elevator):
    """Like run_elevator, but keeps events without a passenger."""
    events = []
    while not elevator.is_idle():
        events += elevator.step(0.1)
    return events


if __name__ == "__main__":
    unittest.main()
