"""The basic classes: Request and Building."""

import json

from .elevator import Elevator, read_floors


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
