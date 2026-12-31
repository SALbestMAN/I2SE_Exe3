"""Runs the whole building: requests, allocator and elevators."""

from .output import OutputWriter


class Simulator:
    DT = 0.1  # seconds in each step

    def __init__(
        self, building, requests, allocator, standby=None, control=None, emergencies=()
    ):
        self.building = building
        self.allocator = allocator
        self.standby = standby  # optional: where empty elevators should wait
        self.control = control  # optional: the control center of the sensors
        self.emergencies = emergencies  # optional: see emergency.py
        self.output = OutputWriter()
        self.time_s = 0.0
        self.steps = 0
        self.total_requests = len(requests)
        self.future = sorted(requests, key=lambda r: r.time_s)  # did not call yet
        self.waiting_times = {}  # request_id -> arrival time - call time
        for elevator in building.elevators:
            elevator.seed = building.seed  # turn on random boarding times

    def run(self):
        """Run until all the passengers have arrived (or left in an emergency)."""
        while not self.is_finished():
            self.step()

    def is_finished(self):
        if any(e.state != "over" for e in self.emergencies):
            return False
        if self.control and self.control.is_repairing():
            return False
        left = sum(len(e.evacuated) for e in self.emergencies)
        return len(self.waiting_times) + left == self.total_requests

    def step(self):
        """Advance the whole building by one step."""
        self.steps += 1
        self.time_s = self.steps * self.DT

        for emergency in self.emergencies:
            emergency.update(self.time_s)
        alarm = next((e for e in self.emergencies if e.is_active()), None)

        # 1. Give each new request to an elevator
        while self.future and self.future[0].time_s <= self.time_s:
            request = self.future.pop(0)
            if alarm:  # this passenger hears the alarm and takes the stairs
                alarm.leave(request, self.time_s, request.src)
            else:
                self._assign(request)

        if self.standby and not alarm:
            self.standby.update(
                self.time_s, [e for e in self.building.elevators if e.in_service]
            )

        # 2. Move all the elevators
        for elevator in self.building.elevators:
            for event, request in elevator.step(self.DT):
                if event == "EVACUATED":
                    alarm.leave(
                        request, self.time_s, elevator.position, elevator.id
                    )
                    continue
                if event == "OVERLOAD":
                    self.control.report(
                        self.time_s,
                        elevator.id,
                        event,
                        f"{request.request_id} waits for the next ride",
                    )
                    continue
                if event == "DOOR_BLOCKED":
                    self.control.report(
                        self.time_s, elevator.id, event, "the door opens again"
                    )
                    continue
                self.output.record(
                    event, self.time_s, request, elevator.id, elevator.position
                )
                if event == "DROPOFF":
                    self.waiting_times[request.request_id] = (
                        self.time_s - request.time_s
                    )

        # 3. Read the sensors
        if self.control:
            self.control.update(self.time_s, repair=not alarm)

    def _assign(self, request):
        if self.standby:
            self.standby.record(request)
        elevator_id = self.allocator.choose(request, self.building.elevators)
        self.building.get_elevator(elevator_id).add_request(request)
        self.output.record("ASSIGN", request.time_s, request, elevator_id, request.src)

    def total_waiting_time(self):
        """The number we want to minimize."""
        return sum(self.waiting_times.values())
