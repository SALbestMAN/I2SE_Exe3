"""Where should an empty elevator wait for the next passenger?

Implements the standby method of: I-N. Tsai et al., "Optimization of Elevator
Standby Scheduling Strategy in Smart Buildings", Applied System Innovation 8(5),
132, 2025. https://www.mdpi.com/2571-5577/8/5/132
"""

import math


class PatternStandby:
    # Values from the paper
    IDLE_BEFORE_MOVING_S = 12  # 0.2 minutes
    WAIT_WEIGHT = 0.7  # w in the paper
    SIGMA = 1.0  # how much a long trip is avoided
    WINDOW_S = 240 * 60  # how long a call is remembered

    def __init__(self):
        self.calls = []  # (time, floor) of the calls so far
        self.idle_since = {}  # elevator id -> time

    def record(self, request):
        """Remember where a passenger called from."""
        self.calls.append((request.time_s, request.src))

    def update(self, time_s, elevators):
        """Send every elevator that is idle for long enough to a good floor."""
        for e in elevators:
            if not e.is_idle():
                self.idle_since.pop(e.id, None)
                e.standby_floor = None
            elif (
                time_s - self.idle_since.setdefault(e.id, time_s)
                >= self.IDLE_BEFORE_MOVING_S
            ):
                if e.standby_floor is None and self.calls:
                    e.standby_floor = self.choose_floor(time_s, e)

    def choose_floor(self, time_s, elevator):
        """The floor with the lowest expected travel to the next calls (Eq. 6)."""
        scores = self._scores(time_s, elevator)
        return min(
            elevator.floors,
            key=lambda f: sum(abs(x - f) * s for x, s in scores.items()),
        )

    def _scores(self, time_s, elevator):
        """How important every floor is now (Eq. 2, 3 and 4)."""
        scores = dict.fromkeys(elevator.floors, 0.0)
        for call_time, floor in self.calls:
            if floor in scores:  # new calls count more than old ones
                age = (time_s - call_time) / self.WINDOW_S
                scores[floor] += self.WAIT_WEIGHT * max(0.0, 1 - age**2)
        for floor in scores:
            distance = floor - elevator.position
            scores[floor] += (1 - self.WAIT_WEIGHT) * math.exp(
                -(distance**2) / (2 * self.SIGMA**2)
            )
        return scores


class SpreadStandby(PatternStandby):
    """Our improvement of the paper's method.

    1. A floor matters less if another empty elevator already waits near it,
       so the empty elevators spread over the building.
    2. The plan is updated after every new call.
    """

    def __init__(self):
        super().__init__()
        self.empty = []

    def update(self, time_s, elevators):
        self.empty = [e for e in elevators if e.is_idle()]
        super().update(time_s, elevators)

    def record(self, request):
        super().record(request)
        for e in self.empty:
            e.standby_floor = None  # choose again in the next update

    def choose_floor(self, time_s, elevator):
        demand = dict.fromkeys(elevator.floors, 0.0)
        for call_time, floor in self.calls:
            if floor in demand:
                age = (time_s - call_time) / self.WINDOW_S
                demand[floor] += max(0.0, 1 - age**2)

        others = [
            e.position if e.standby_floor is None else e.standby_floor
            for e in self.empty
            if e is not elevator
        ]

        def expected_distance(f):
            """Distance from the next call to the closest empty elevator."""
            return sum(
                weight * min(abs(floor - place) for place in [f, *others])
                for floor, weight in demand.items()
            )

        return min(
            elevator.floors,
            key=lambda f: (expected_distance(f), abs(f - elevator.position)),
        )
