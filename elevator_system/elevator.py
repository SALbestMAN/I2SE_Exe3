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
        self.standby_floor = None  # where to wait when there is nothing to do
        self.empty_goal = None  # the floor it is going to without passengers
        self.in_service = True  # False: it does not get new passengers
        self.capacity = self._normal_capacity()
        self.recall_floor = None  # emergency: go there and let everybody out
        self.recall_done = False
        self.sensors = None  # optional, see sensors.py

        # Seed for random boarding times. None means: always use the average.
        self.seed = None

    # ---------- Questions about the elevator ----------

    def can_serve(self, src, dst):
        """Does this elevator stop at both floors?"""
        return src in self.floors and dst in self.floors

    def is_full(self):
        return len(self.passengers) >= self.capacity

    def _normal_capacity(self):
        """How many average passengers may enter."""
        return min(self.max_persons, int(self.max_weight_kg // PASSENGER_WEIGHT_KG))

    def is_idle(self):
        """True if it has nothing to do."""
        return not self.waiting and not self.passengers and self.door_action is None

    # ---------- Actions ----------

    def add_request(self, request):
        self.waiting.append(request)

    def step(self, dt):
        """Advance by dt seconds.

        Returns the events that happened: a list of (event, request).
        The events are PICKUP and DROPOFF. With sensors also OVERLOAD and DOOR_BLOCKED.
        """
        if self.recall_floor is not None:
            return self._step_recall(dt)
        if self.door_action is not None:
            return self._step_doors(dt)
        self.target = self._choose_target()
        if self.target is None:
            self._move_empty(dt)
            return []
        if self.target == self.position:
            self._start_door_action("open", None, self.door_open_s)
            return self._step_doors(dt)
        self._move(dt)
        return []

    # ---------- Emergency ----------

    def closest_stop(self):
        """The first floor where the elevator can stop now."""
        if self.speed == 0:
            return min(self.floors, key=lambda f: abs(f - self.position))
        goal = self.empty_goal if self.target is None else self.target
        ahead = [f for f in self.floors if f == goal or self._can_stop_at(f)]
        return min(ahead, key=self._distance_ahead)

    def recall(self, floor):
        """Go to this floor, and let everybody out there.

        Returns the passengers who still waited: they do not get this elevator.
        """
        left, self.waiting = self.waiting, []
        if self.speed > 0:  # turn at the closest floor, if the goal is behind us
            self.empty_goal = floor if self._can_stop_at(floor) else self.closest_stop()
        self.recall_floor = self.standby_floor = floor
        self.recall_done = False
        self.target = None
        if self.position == floor and self.door_action not in (None, "close"):
            self._start_door_action("open", None, 0.0)  # the door is already open
        elif self.door_action is not None:
            self._start_door_action("close", None, self.door_close_s)
        return left

    def is_recalled(self):
        """Is it at the emergency floor, empty and with an open door?"""
        return self.recall_floor is not None and self.recall_done

    def release(self):
        """The emergency is over: close the door and work again."""
        self.recall_floor = None
        self.recall_done = False
        self.standby_floor = None
        self._start_door_action("close", None, self.door_close_s)

    def _step_recall(self, dt):
        if self.recall_done:
            return []  # waits with an open door
        if self.door_action is None:
            self._move_empty(dt)  # it does not stop for passengers
            if self.speed == 0 and self.position == self.recall_floor:
                self._start_door_action("open", None, self.door_open_s)
            return []

        self.door_time_left -= dt
        if self.door_time_left > 1e-9:
            return []
        events = []
        if self.door_action == "close":
            self.door_action = None
            return []
        if self.door_action == "exit":
            self.passengers.remove(self.door_request)
            events.append(("EVACUATED", self.door_request))
        if self.passengers:
            r = self.passengers[0]
            self._start_door_action("exit", r, self._boarding_duration(r, "exit"))
        else:
            self.recall_done = True
            self._start_door_action("open", None, 0.0)
        return events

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

    # ---------- Moving ----------

    def _move_empty(self, dt):
        """Go to the standby floor without passengers, and keep the doors closed."""
        if self.speed == 0:
            if self.waiting or self.standby_floor in (None, self.position):
                return
            self.direction = UP if self.standby_floor > self.position else DOWN
            self.empty_goal = self.standby_floor
        elif self.waiting or self.standby_floor != self.empty_goal:
            # A new passenger is behind us: stop as soon as possible, then turn
            self.empty_goal = min(
                (
                    f
                    for f in self.floors
                    if f == self.empty_goal or self._can_stop_at(f)
                ),
                key=self._distance_ahead,
            )
        self._drive_to(self.empty_goal, dt)

    def _move(self, dt):
        if self._drive_to(self.target, dt):
            self._start_door_action("open", None, self.door_open_s)

    def _drive_to(self, floor, dt):
        """Move for dt seconds. Returns True if the elevator arrived."""
        distance = self._distance_ahead(floor)
        self.speed = min(
            self.speed + self.acceleration * dt,  # speed up
            self.max_speed,  # speed limit
            math.sqrt(2 * self.acceleration * distance),
        )  # brake in time
        if self.speed * dt >= distance:  # arrived
            self.position = floor
            self.speed = 0.0
            return True
        self.position += self.direction * self.speed * dt
        return False

    # ---------- Doors and passengers ----------

    def _start_door_action(self, action, request, duration):
        self.door_action = action
        self.door_request = request
        self.door_time_left = duration

    def _boarding_duration(self, request, action):
        """Seconds for one passenger to get on or off.

        The random value depends only on the seed, the passenger and the action,
        so a passenger is equally fast in every allocation method.
        """
        mean = self.boarding_time["mean"]
        if self.seed is None:
            return mean
        rng = random.Random(f"{self.seed}-{request.request_id}-{action}")
        return max(
            self.boarding_time["min"], rng.gauss(mean, self.boarding_time["std"])
        )

    def _step_doors(self, dt):
        self.door_time_left -= dt
        if self.door_time_left > 1e-9:
            return []

        # The current action is finished
        events = []
        if self.door_action == "exit":
            self.passengers.remove(self.door_request)
            events.append(("DROPOFF", self.door_request))
            if self.sensors:
                self.capacity = self._normal_capacity()  # there is place again
        elif self.door_action == "board" and self._is_too_heavy_with(self.door_request):
            self.capacity = len(self.passengers)  # the passenger steps back
            events.append(("OVERLOAD", self.door_request))
        elif self.door_action == "board":
            self.waiting.remove(self.door_request)
            self.passengers.append(self.door_request)
            events.append(("PICKUP", self.door_request))

        if (
            self.door_action == "close"
            and self.sensors
            and self.sensors.is_door_blocked()
        ):
            events.append(("DOOR_BLOCKED", None))
            self._start_door_action("open", None, self.door_open_s)
        elif self.door_action == "close":
            self.door_action = None
        else:
            self._next_door_action()
        return events

    def _is_too_heavy_with(self, request):
        """What the weight sensor shows when one more passenger steps in."""
        if self.sensors is None:
            return False
        return self.sensors.weight_of([*self.passengers, request]) > self.max_weight_kg

    def _next_door_action(self):
        """First everybody gets off, then people get on, then the door closes."""
        for r in self.passengers:
            if r.dst == self.position:
                self._start_door_action("exit", r, self._boarding_duration(r, "exit"))
                return
        self._turn_if_needed()
        if not self.is_full():
            for r in self.waiting:
                if r.src == self.position and r.direction() == self.direction:
                    self._start_door_action(
                        "board", r, self._boarding_duration(r, "board")
                    )
                    return
        self._start_door_action("close", None, self.door_close_s)


def read_floors(value):
    """Floors can be a range {"min": 0, "max": 3} or a list [0, 2, 3]."""
    if isinstance(value, dict):
        return list(range(value["min"], value["max"] + 1))
    return sorted(value)
