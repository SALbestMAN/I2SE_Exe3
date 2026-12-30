"""Small buildings and helper functions for the tests."""

from elevator_system.models import Building


def make_building(floors=10, start_floors=(0,), max_persons=8):
    """A building with one elevator for each start floor: E1, E2, ..."""
    elevators = [
        {
            "id": f"E{i}",
            "floors": {"min": 0, "max": floors - 1},
            "initial_floor": start,
            "max_weight_kg": 1000,
            "max_persons": max_persons,
            "door_open_s": 1.0,
            "door_close_s": 1.0,
            "max_speed_floors_per_s": 1.0,
            "acceleration_floors_per_s2": 1.0,
            "boarding_time_s": {"mean": 1.0, "std": 0.2, "min": 0.5},
        }
        for i, start in enumerate(start_floors, start=1)
    ]
    return Building(
        {
            "seed": 1,
            "building": {
                "name": "Test",
                "floors": {"min": 0, "max": floors - 1},
                "elevators": elevators,
            },
        }
    )


def run_elevator(elevator):
    """Move one elevator until it is idle. Returns the events in order."""
    events = []
    for _ in range(100_000):
        if elevator.is_idle():
            return events
        for kind, request in elevator.step(0.1):
            events.append((kind, request.request_id))
    raise AssertionError("The elevator never finished")
