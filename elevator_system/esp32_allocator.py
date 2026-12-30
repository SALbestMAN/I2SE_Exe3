"""Asks the ESP32 which elevator should take a request, over WiFi."""

import json
import urllib.error
import urllib.request

from .allocator import Allocator, find_options
from .elevator import PASSENGER_WEIGHT_KG

DOOR_ACTIONS = [None, "open", "exit", "board", "close"]  # same order as in elevator.h


class Esp32Allocator(Allocator):
    TIMEOUT_S = 5
    TRIES = 3
    VERSION = "version 2"  # must be the same as in elevator_allocator.ino

    def __init__(self, address):
        """`address` is what the Serial Monitor shows, such as 192.168.0.153"""
        self.address = address.replace("http://", "").strip("/")
        # Go directly to the ESP32, even if the computer uses a proxy
        self.opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))

    def connect(self):
        """Check that the ESP32 answers and runs the right program."""
        if self.VERSION not in self._send("/"):
            raise ConnectionError(
                "The ESP32 has an old program. " "Upload esp32/elevator_allocator again"
            )

    def choose(self, request, elevators):
        options = find_options(request, elevators)
        answer = json.loads(
            self._send(
                "/choose",
                {
                    "request_id": request.request_id,
                    "src": request.src,
                    "dst": request.dst,
                    "elevators": [describe(e) for e in options],
                },
            )
        )
        if answer["request_id"] != request.request_id:
            raise ConnectionError("The ESP32 answered about another request")
        return answer["elevator_id"]

    def _send(self, path, message=None):
        data = None if message is None else json.dumps(message).encode()
        url = f"http://{self.address}{path}"
        for _ in range(self.TRIES):
            try:
                headers = {"Content-Type": "application/json"}
                http_request = urllib.request.Request(url, data, headers)
                with self.opener.open(http_request, timeout=self.TIMEOUT_S) as answer:
                    return answer.read().decode()
            except (urllib.error.URLError, OSError) as problem:
                error = problem
        raise ConnectionError(f"No answer from the ESP32 at {url}: {error}")


def describe(elevator):
    """Everything the ESP32 needs to know about one elevator."""
    # Passengers get numbers, because C++ does not know our Request objects
    people = elevator.waiting + elevator.passengers
    numbers = {id(r): i for i, r in enumerate(people)}

    def pack(requests):
        return [[numbers[id(r)], r.src, r.dst] for r in requests]

    return {
        "id": elevator.id,
        "floors": elevator.floors,
        "capacity": min(
            elevator.max_persons, int(elevator.max_weight_kg // PASSENGER_WEIGHT_KG)
        ),
        "door_open_s": elevator.door_open_s,
        "door_close_s": elevator.door_close_s,
        "boarding_s": elevator.boarding_time["mean"],
        "max_speed": elevator.max_speed,
        "acceleration": elevator.acceleration,
        "position": elevator.position,
        "speed": elevator.speed,
        "direction": elevator.direction,
        "target": elevator.target,
        "empty_goal": elevator.empty_goal,
        "waiting": pack(elevator.waiting),
        "passengers": pack(elevator.passengers),
        "door_action": DOOR_ACTIONS.index(elevator.door_action),
        "door_passenger": numbers.get(id(elevator.door_request), -1),
        "door_time_left": elevator.door_time_left,
    }
