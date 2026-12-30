"""Runs the whole building: requests, allocator and elevators."""

from .output import OutputWriter


class Simulator:
    DT = 0.1  # seconds in each step

    def __init__(self, building, requests, allocator, standby=None):
        self.building = building
        self.allocator = allocator
        self.standby = standby  # optional: where empty elevators should wait
        self.output = OutputWriter()
        self.time_s = 0.0
        self.steps = 0
        self.total_requests = len(requests)
        self.future = sorted(requests, key=lambda r: r.time_s)  # did not call yet
        self.waiting_times = {}  # request_id -> arrival time - call time
        for elevator in building.elevators:
            elevator.seed = building.seed  # turn on random boarding times

    def run(self):
        """Run until all the passengers have arrived."""
        while not self.is_finished():
            self.step()

    def is_finished(self):
        return len(self.waiting_times) == self.total_requests

    def step(self):
        """Advance the whole building by one step."""
        self.steps += 1
        self.time_s = self.steps * self.DT

        # 1. Give each new request to an elevator
        while self.future and self.future[0].time_s <= self.time_s:
            self._assign(self.future.pop(0))

        if self.standby:
            self.standby.update(self.time_s, self.building.elevators)

        # 2. Move all the elevators
        for elevator in self.building.elevators:
            for event, request in elevator.step(self.DT):
                self.output.record(
                    event, self.time_s, request, elevator.id, elevator.position
                )
                if event == "DROPOFF":
                    self.waiting_times[request.request_id] = (
                        self.time_s - request.time_s
                    )

    def _assign(self, request):
        if self.standby:
            self.standby.record(request)
        elevator_id = self.allocator.choose(request, self.building.elevators)
        self.building.get_elevator(elevator_id).add_request(request)
        self.output.record("ASSIGN", request.time_s, request, elevator_id, request.src)

    def total_waiting_time(self):
        """The number we want to minimize."""
        return sum(self.waiting_times.values())
