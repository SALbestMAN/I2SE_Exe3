"""The basic classes: Request, Elevator and Building."""

import json


class Request:
    """One passenger call."""

    def __init__(self, request_id, time_s, src, dst):
        self.request_id = request_id
        self.time_s = time_s
        self.src = src
        self.dst = dst

    def direction(self):
        """1 means up, -1 means down."""
        return 1 if self.dst > self.src else -1


class Elevator:
    """One elevator. The moving part will be added with the simulator."""

    def __init__(self, data):
        self.id = data["id"]
        self.floors = read_floors(data["floors"])
        self.position = data["initial_floor"]
        self.max_persons = data["max_persons"]
        self.max_weight_kg = data["max_weight_kg"]
        self.door_open_s = data["door_open_s"]
        self.door_close_s = data["door_close_s"]
        self.max_speed = data["max_speed_floors_per_s"]
        self.acceleration = data["acceleration_floors_per_s2"]
        self.boarding_time = data["boarding_time_s"]

    def can_serve(self, src, dst):
        """Does this elevator stop at both floors?"""
        return src in self.floors and dst in self.floors


class Building:
    """The floors and the elevators."""

    def __init__(self, data):
        building = data["building"]
        self.seed = data["seed"]
        self.name = building["name"]
        self.floors = read_floors(building["floors"])
        self.lobby_floor = building.get("metadata", {}).get(
            "lobby_floor", self.floors[0]
        )
        self.elevators = [Elevator(e) for e in building["elevators"]]

    @staticmethod
    def from_file(path):
        """Create a building from the JSON file."""
        with open(path, encoding="utf-8") as file:
            return Building(json.load(file))

    def get_elevator(self, elevator_id):
        for elevator in self.elevators:
            if elevator.id == elevator_id:
                return elevator
        raise ValueError(f"No elevator with id {elevator_id}")

    def can_travel(self, src, dst):
        """Is there an elevator that serves both floors?"""
        return any(e.can_serve(src, dst) for e in self.elevators)


def read_floors(value):
    """Floors can be a range {"min": 0, "max": 3} or a list [0, 2, 3]."""
    if isinstance(value, dict):
        return list(range(value["min"], value["max"] + 1))
    return sorted(value)
