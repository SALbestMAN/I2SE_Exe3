"""Moves one elevator with two passengers and prints what happens."""

from elevator_system.models import Building, Request

DT = 0.1  # seconds in each step

elevator = Building.from_file("config/building.json").get_elevator("A")
elevator.add_request(Request("P1", 0, 0, 7))  # from floor 0 to 7
elevator.add_request(Request("P2", 0, 3, 5))  # from floor 3 to 5

steps = 0
while not elevator.is_idle():
    events = elevator.step(DT)
    steps += 1
    for kind, request in events:
        print(
            f"{steps * DT:5.1f}s  floor {elevator.position}  {kind:8} {request.request_id}"
        )
print(f"{steps * DT:5.1f}s  done")
