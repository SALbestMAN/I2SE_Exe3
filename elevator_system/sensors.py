"""The sensors of the elevators, and the control center that watches them.

There are no real sensors in the project, so the readings are simulated.
"""

import csv
import os
import random


class Reading:
    """What the sensors of one elevator measured at one moment."""

    def __init__(
        self, time_s, elevator_id, position, speed, weight_kg, vibration, door
    ):
        self.time_s = time_s
        self.elevator_id = elevator_id
        self.position = position
        self.speed = speed
        self.weight_kg = weight_kg
        self.vibration = vibration
        self.door = door


class ElevatorSensors:
    """The simulated sensors of one elevator."""

    BLOCKED_CHANCE = 0.05  # how often something blocks the closing door
    WEAR_PER_MINUTE = 10  # extra vibration of a worn elevator

    def __init__(self, seed, elevator_id, worn=False):
        self.seed = seed
        self.worn = worn
        self.door_random = random.Random(f"{seed}-{elevator_id}-door")
        self.noise = random.Random(f"{seed}-{elevator_id}-noise")

    def weight_of(self, passengers):
        """The weight sensor. Every passenger has a different weight."""
        return sum(self._passenger_weight(r) for r in passengers)

    def _passenger_weight(self, request):
        rng = random.Random(f"{self.seed}-{request.request_id}-weight")
        return min(130, max(45, rng.gauss(75, 15)))

    def is_door_blocked(self):
        """The door sensor. Checked every time the door closes."""
        return self.door_random.random() < self.BLOCKED_CHANCE

    def read(self, time_s, elevator):
        """Measure everything now."""
        vibration = 0.0
        if elevator.speed > 0:  # there is no vibration when it stands
            vibration = 20 + self.noise.gauss(0, 3)
            if self.worn:
                vibration += self.WEAR_PER_MINUTE * time_s / 60
        return Reading(
            time_s,
            elevator.id,
            elevator.position,
            elevator.speed,
            self.weight_of(elevator.passengers),
            vibration,
            elevator.door_action or "closed",
        )


class ControlCenter:
    """Collects the readings of all the elevators and reacts to problems."""

    READ_EVERY_S = 1.0
    WARNING_VIBRATION = 40  # drive slowly and call a technician
    DANGER_VIBRATION = 70  # do not take new passengers
    AVERAGE_OF = 10  # one strange reading is not a problem
    SPEED_MARGIN = 1.1  # 10% above the limit is too fast

    def __init__(self, building, worn_id=None):
        self.building = building
        self.readings = []
        self.alerts = []  # (time, elevator id, problem, reaction)
        self.vibrations = {}  # elevator id -> the last readings while moving
        self.slow_speed = {}  # elevator id -> its new speed limit
        self.next_read_s = 0.0
        for e in building.elevators:
            e.sensors = ElevatorSensors(building.seed, e.id, worn=e.id == worn_id)
            self.vibrations[e.id] = []

    def update(self, time_s):
        """Called in every step of the simulation."""
        for e in self.building.elevators:
            if e.id in self.slow_speed and e.speed == 0:  # never brake suddenly
                e.max_speed = self.slow_speed[e.id]
        if time_s < self.next_read_s:
            return
        self.next_read_s += self.READ_EVERY_S
        for e in self.building.elevators:
            reading = e.sensors.read(time_s, e)
            self.readings.append(reading)
            self.check(reading, e)

    def report(self, time_s, elevator_id, problem, reaction):
        self.alerts.append((time_s, elevator_id, problem, reaction))

    def check(self, reading, elevator):
        """Look for problems in one reading."""
        if not elevator.in_service:
            return

        if reading.speed > elevator.max_speed * self.SPEED_MARGIN:
            elevator.speed = 0.0
            self._slow_down(elevator)
            self._stop_service(reading, elevator, "OVERSPEED", "emergency brake")
            return

        if not elevator.floors[0] <= reading.position <= elevator.floors[-1]:
            self._stop_service(reading, elevator, "WRONG_POSITION", "check the sensor")
            return

        if reading.speed > 0:
            last = self.vibrations[elevator.id]
            last.append(reading.vibration)
            if len(last) < self.AVERAGE_OF:
                return
            average = sum(last[-self.AVERAGE_OF :]) / self.AVERAGE_OF
            if average > self.DANGER_VIBRATION:
                self._stop_service(
                    reading, elevator, "VIBRATION_DANGER", "repair needed"
                )
            elif (
                average > self.WARNING_VIBRATION and elevator.id not in self.slow_speed
            ):
                self._slow_down(elevator)
                self.report(
                    reading.time_s,
                    elevator.id,
                    "VIBRATION_WARNING",
                    "half speed, call a technician",
                )

    def _slow_down(self, elevator):
        self.slow_speed.setdefault(elevator.id, elevator.max_speed / 2)

    def _stop_service(self, reading, elevator, problem, reaction):
        """No new passengers. The ones it already has still arrive."""
        if self._can_replace(elevator):
            elevator.in_service = False
            reaction += ", no new passengers"
        elif any(a[1:3] == (elevator.id, problem) for a in self.alerts):
            return  # already reported
        self.report(reading.time_s, elevator.id, problem, reaction)

    def _can_replace(self, elevator):
        """Can the other elevators serve all of its trips?"""
        others = [
            e for e in self.building.elevators if e.in_service and e is not elevator
        ]
        return all(
            any(e.can_serve(src, dst) for e in others)
            for src in elevator.floors
            for dst in elevator.floors
            if src != dst
        )

    def save(self, folder):
        """Write readings.csv and alerts.csv."""
        os.makedirs(folder, exist_ok=True)
        with open(
            os.path.join(folder, "readings.csv"), "w", newline="", encoding="utf-8"
        ) as file:
            writer = csv.writer(file)
            writer.writerow(
                [
                    "time_s",
                    "elevator_id",
                    "position",
                    "speed",
                    "weight_kg",
                    "vibration",
                    "door",
                ]
            )
            for r in self.readings:
                writer.writerow(
                    [
                        f"{r.time_s:.1f}",
                        r.elevator_id,
                        f"{r.position:.2f}",
                        f"{r.speed:.2f}",
                        f"{r.weight_kg:.0f}",
                        f"{r.vibration:.1f}",
                        r.door,
                    ]
                )
        with open(
            os.path.join(folder, "alerts.csv"), "w", newline="", encoding="utf-8"
        ) as file:
            writer = csv.writer(file)
            writer.writerow(["time_s", "elevator_id", "problem", "reaction"])
            for time_s, *rest in self.alerts:
                writer.writerow([f"{time_s:.1f}", *rest])
