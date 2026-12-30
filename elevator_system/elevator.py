"""One elevator: its data, its state, and how it moves."""

import math
import random

PASSENGER_WEIGHT_KG = 80
UP, DOWN = 1, -1


class Elevator:
    def __init__(self, data):
        # Fixed data, from the JSON file
        self.id = data["id"]
        self.floors = read_floors(data["floors"])
        self.max_persons = data["max_persons"]
        self.max_weight_kg = data["max_weight_kg"]
        self.door_open_s = data["door_open_s"]
        self.door_close_s = data["door_close_s"]
        self.max_speed = data["max_speed_floors_per_s"]
        self.acceleration = data["acceleration_floors_per_s2"]
        self.boarding_time = data["boarding_time_s"]

        # State, changes during the simulation
        self.position = data["initial_floor"]
        self.speed = 0.0
        self.direction = UP
        self.target = None  # the floor it is moving to
        self.waiting = []  # requests assigned to it, not picked up yet
        self.passengers = []  # requests inside the elevator
        self.door_action = None  # "open", "exit", "board", "close" or None
        self.door_request = None  # who is getting on or off now
        self.door_time_left = 0.0

        # Seed for random boarding times. None means: always use the average.
        self.seed = None

    # ---------- Questions about the elevator ----------

    def can_serve(self, src, dst):
        """Does this elevator stop at both floors?"""
        return src in self.floors and dst in self.floors

    def is_full(self):
        by_weight = self.max_weight_kg // PASSENGER_WEIGHT_KG
        return len(self.passengers) >= min(self.max_persons, by_weight)

    def is_idle(self):
        """True if it has nothing to do."""
        return not self.waiting and not self.passengers and self.door_action is None

    # ---------- Actions ----------

    def add_request(self, request):
        self.waiting.append(request)

    def step(self, dt):
        """Advance by dt seconds.

        Returns the events that happened: a list of ("PICKUP" or "DROPOFF", request).
        """
        if self.door_action is not None:
            return self._step_doors(dt)
        self.target = self._choose_target()
        if self.target is None:
            return []
        if self.target == self.position:
            self._start_door_action("open", None, self.door_open_s)
            return self._step_doors(dt)
        self._move(dt)
        return []

    # ---------- Choosing where to go ----------

    def _choose_target(self):
        """The next floor to stop at, or None if there is nothing to do."""
        if self.speed == 0:
            self._turn_if_needed()

        # First choice: the nearest stop on the way, in the current direction
        stops = [r.dst for r in self.passengers]
        if not self.is_full():
            stops += [r.src for r in self.waiting if r.direction() == self.direction]
        stops = [f for f in stops if self._can_stop_at(f)]
        if stops:
            return min(stops, key=self._distance_ahead)

        # Otherwise: the farthest passenger who wants the other direction
        others = [r.src for r in self.waiting if self._can_stop_at(r.src)]
        return max(others, key=self._distance_ahead, default=None)

    def _turn_if_needed(self):
        """Change direction if there is no more work in the current one."""
        work_ahead = self.passengers or any(
            self._distance_ahead(r.src) > 0
            or (r.src == self.position and r.direction() == self.direction)
            for r in self.waiting
        )
        if self.waiting and not work_ahead:
            self.direction = -self.direction

    def _distance_ahead(self, floor):
        """Floors left to `floor`. Negative if it is behind the elevator."""
        return (floor - self.position) * self.direction

    def _can_stop_at(self, floor):
        """Is the floor ahead, with enough distance to brake?"""
        if floor == self.target and self.speed > 0:
            return True
        braking_distance = self.speed**2 / (2 * self.acceleration)
        return self._distance_ahead(floor) >= braking_distance

    #
