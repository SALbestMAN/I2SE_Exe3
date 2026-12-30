"""The allocation methods: which elevator should take a new request?"""

import copy
from abc import ABC, abstractmethod


class Allocator(ABC):
    """The base class of all the allocation methods."""

    @abstractmethod
    def choose(self, request, elevators):
        """Return the ID of the elevator that will take the request."""


class NearestAllocator(Allocator):
    """Baseline: the elevator closest to the source floor."""

    def choose(self, request, elevators):
        options = find_options(request, elevators)
        best = min(options, key=lambda e: abs(e.position - request.src))
        return best.id


class ClosestCarAllocator(Allocator):
    """The baseline of the paper (Tsai et al., 2025).

    The closest idle elevator. If all are busy: the one with the shortest queue.
    """

    def choose(self, request, elevators):
        options = find_options(request, elevators)

        def distance(e):
            return abs(e.position - request.src)

        idle = [e for e in options if e.is_idle()]
        if idle:
            return min(idle, key=distance).id
        return min(
            options, key=lambda e: (len(e.waiting) + len(e.passengers), distance(e))
        ).id


class LocalAllocator(Allocator):
    """Our method: the elevator whose total time grows the least."""

    DT = 0.1  # seconds in each step of the dry run

    def choose(self, request, elevators):
        options = find_options(request, elevators)
        best = min(options, key=lambda e: self.cost(request, e))
        return best.id

    def cost(self, request, elevator):
        """How many seconds this request adds to the total time."""
        before, _ = self._dry_run(elevator)
        after, _ = self._dry_run(elevator, request)
        return after - before

    def _dry_run(self, elevator, new_request=None):
        """Play the elevator's future on a copy, until everybody arrives.

        Returns the sum of the times left for all of its passengers, and
        when the elevator will be free.
        """
        elevator = copy_elevator(elevator)
        if new_request is not None:
            elevator.add_request(new_request)

        time_s = 0.0
        total = 0.0
        while elevator.waiting or elevator.passengers:
            events = elevator.step(self.DT)
            time_s += self.DT
            for kind, _ in events:
                if kind == "DROPOFF":
                    total += time_s
        return total, time_s


def find_options(request, elevators):
    """The working elevators that serve both floors of the request."""
    options = [
        e for e in elevators if e.in_service and e.can_serve(request.src, request.dst)
    ]
    if not options:
        raise ValueError(f"No elevator can serve request {request.request_id}")
    return options


def copy_elevator(elevator):
    """A copy that can move without changing the real elevator."""
    result = copy.copy(elevator)
    result.waiting = list(elevator.waiting)
    result.passengers = list(elevator.passengers)
    result.sensors = None  # blocked doors are not known in advance
    result.seed = None  # and neither are the real boarding times
    return result
