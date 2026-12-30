"""A small AI model that learns the traffic of the building.

It answers two questions about the last calls:
1. What kind of traffic is it now: morning, evening, lunch or even?
2. How much does it cost to keep an elevator busy in this traffic?
The answers were learned from examples, see train_ai.py.
"""

import json
import math
import os

from .allocator import LocalAllocator, find_options

MODEL_PATH = os.path.join(os.path.dirname(__file__), "..", "data", "traffic_model.json")


class TrafficModel:
    def __init__(self, data):
        self.trip_chances = data["trip_chances"]  # pattern -> kind of trip -> chance
        self.rates = data["rates"]  # calls per minute for one elevator
        self.busy_weights = data["busy_weights"]  # pattern -> one weight for each rate

    @staticmethod
    def from_file(path=MODEL_PATH):
        with open(path, encoding="utf-8") as file:
            return TrafficModel(json.load(file))

    def pattern_chances(self, kinds):
        """How likely every pattern is, after seeing these trips (naive Bayes)."""
        scores = {
            pattern: sum(math.log(chances[kind]) for kind in kinds)
            for pattern, chances in self.trip_chances.items()
        }
        best = max(scores.values())
        chances = {pattern: math.exp(score - best) for pattern, score in scores.items()}
        total = sum(chances.values())
        return {pattern: chance / total for pattern, chance in chances.items()}

    def busy_weight(self, kinds, rate):
        """The learned weight for this traffic. More calls: a higher weight."""
        return sum(
            chance * self._weight_at(self.busy_weights[pattern], rate)
            for pattern, chance in self.pattern_chances(kinds).items()
        )

    def _weight_at(self, weights, rate):
        """A straight line between the two closest rates that were learned."""
        if rate <= self.rates[0]:
            return weights[0]
        for i in range(1, len(self.rates)):
            if rate <= self.rates[i]:
                part = (rate - self.rates[i - 1]) / (self.rates[i] - self.rates[i - 1])
                return weights[i - 1] + part * (weights[i] - weights[i - 1])
        return weights[-1]


def trip_kind(request, lobby_floor):
    """The model only looks at how a trip uses the lobby."""
    if request.src == lobby_floor:
        return "from_lobby"
    if request.dst == lobby_floor:
        return "to_lobby"
    return "other"


class BusyCostAllocator(LocalAllocator):
    """Our method, with a price for keeping an elevator busy.

    In rush hour a busy elevator makes the next passengers wait.
    """

    def __init__(self, weight=0.0):
        self.weight = weight

    def cost(self, request, elevator):
        before, free_before = self._dry_run(elevator)
        after, free_after = self._dry_run(elevator, request)
        return (after - before) + self.weight * (free_after - free_before)


class AiAllocator(BusyCostAllocator):
    """The AI model changes the price all the time, to match the traffic."""

    MEMORY_S = 180  # how long a call is remembered

    def __init__(self, lobby_floor=0, model=None):
        super().__init__()
        self.lobby_floor = lobby_floor
        self.model = model or TrafficModel.from_file()
        self.calls = []  # (time, kind of trip)

    def choose(self, request, elevators):
        self._learn_from(request, len(find_options(request, elevators)))
        return super().choose(request, elevators)

    def _learn_from(self, request, working_elevators):
        """Add the call to the memory and update the weight."""
        now = request.time_s
        self.calls.append((now, trip_kind(request, self.lobby_floor)))
        self.calls = [c for c in self.calls if now - c[0] <= self.MEMORY_S]
        minutes = max(60, min(now, self.MEMORY_S)) / 60
        rate = len(self.calls) / minutes / working_elevators
        self.weight = self.model.busy_weight([kind for _, kind in self.calls], rate)

    def traffic_now(self):
        """The most likely pattern and its chance."""
        chances = self.model.pattern_chances([kind for _, kind in self.calls])
        pattern = max(chances, key=chances.get)
        return pattern, chances[pattern]
