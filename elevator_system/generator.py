"""Creates a random list of requests and saves it to a CSV file."""

import argparse
import csv
import os
import random

from .models import Building, Request

# How often trips use the lobby: (weight of trips FROM it, weight of trips TO it).
# A trip between two other floors has weight 1.
PATTERNS = {
    "morning": (30, 1),
    "evening": (1, 30),
    "lunch": (10, 10),
    "even": (1, 1),
}

# A whole day in the city: (from hour, to hour, pattern, calls in one hour)
DAY = [
    (0, 6, "even", 1),
    (6, 7, "even", 4),
    (7, 10, "morning", 12),
    (10, 12, "even", 7),
    (12, 14, "lunch", 12),
    (14, 17, "even", 7),
    (17, 19, "evening", 12),
    (19, 23, "even", 5),
    (23, 24, "even", 2),
]
HOUR_S = 60  # one hour of the city takes 60 seconds, so a day takes 24 minutes


class RequestGenerator:
    def __init__(self, building, pattern="lunch"):
        self.building = building
        self.from_lobby, self.to_lobby = PATTERNS[pattern]

    def generate(self, count, duration_s, seed=None):
        """Return `count` requests, ordered by time."""
        rng = random.Random(self.building.seed if seed is None else seed)

        # 1. Random call times
        times = sorted(rng.uniform(0, duration_s) for _ in range(count))

        # 2. All the possible trips, and how likely each one is
        trips = [
            (src, dst)
            for src in self.building.floors
            for dst in self.building.floors
            if src != dst and self.building.can_travel(src, dst)
        ]
        weights = [self._weight(src, dst) for src, dst in trips]

        # 3. A random trip for each time
        requests = []
        for number, time_s in enumerate(times, start=1):
            src, dst = rng.choices(trips, weights)[0]
            requests.append(Request(f"P{number}", round(time_s, 2), src, dst))
        return requests

    def _weight(self, src, dst):
        if src == self.building.lobby_floor:
            return self.from_lobby
        if dst == self.building.lobby_floor:
            return self.to_lobby
        return 1

    def save(self, path, requests):
        """Write the requests to a CSV file."""
        folder = os.path.dirname(path)
        if folder:
            os.makedirs(folder, exist_ok=True)
        with open(path, "w", newline="", encoding="utf-8") as file:
            writer = csv.writer(file)
            writer.writerow(["request_id", "time_s", "src", "dst"])
            for r in requests:
                writer.writerow([r.request_id, r.time_s, r.src, r.dst])


def generate_day(building, day=1):
    """Requests for 24 hours. The traffic changes with the time of the day.

    A building with more elevators also has more calls. Every day is different.
    """
    requests = []
    for start, end, pattern, calls in DAY:
        hours = end - start
        count = max(1, round(calls * hours * len(building.elevators) / 3))
        generator = RequestGenerator(building, pattern)
        seed = f"{building.seed}-{day}-{start}"
        for r in generator.generate(count, hours * HOUR_S, seed):
            r.request_id = f"P{len(requests) + 1}"
            r.time_s = round(r.time_s + start * HOUR_S, 2)
            requests.append(r)
    return requests


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("building", help="building JSON file")
    parser.add_argument("output", help="CSV file to create")
    parser.add_argument("--pattern", choices=PATTERNS, default="lunch")
    parser.add_argument("--count", type=int, default=100, help="number of requests")
    parser.add_argument("--duration", type=float, default=600, help="seconds")
    args = parser.parse_args()

    generator = RequestGenerator(Building.from_file(args.building), args.pattern)
    requests = generator.generate(args.count, args.duration)
    generator.save(args.output, requests)
    print(f"Created {len(requests)} requests in {args.output}")


if __name__ == "__main__":
    main()
