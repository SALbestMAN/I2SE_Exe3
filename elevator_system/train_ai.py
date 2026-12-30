"""Trains the traffic model and saves it to data/traffic_model.json.

Example (takes a few minutes):
    python3 -m elevator_system.train_ai config/building.json
"""

import argparse
import json
from collections import Counter
from multiprocessing import Pool

from .generator import PATTERNS, RequestGenerator
from .models import Building
from .simulator import Simulator
from .traffic_ai import MODEL_PATH, BusyCostAllocator, trip_kind

RATES = [1, 3, 5, 7]  # calls per minute for one elevator
WEIGHTS = [0, 0.5, 1, 1.5, 2, 2.5, 3]  # the weights to try
SEEDS = range(1001, 1025)  # used only for training
COUNT = 100  # passengers in each list


def learn_trip_chances(path):
    """Count how often every kind of trip appears in every pattern."""
    result = {}
    for pattern in PATTERNS:
        counts = Counter(from_lobby=1, to_lobby=1, other=1)  # no chance is 0
        for seed in SEEDS:
            building = Building.from_file(path)
            building.seed = seed
            for r in RequestGenerator(building, pattern).generate(COUNT, 600):
                counts[trip_kind(r, building.lobby_floor)] += 1
        total = sum(counts.values())
        result[pattern] = {kind: round(n / total, 4) for kind, n in counts.items()}
    return result


def total_time(job):
    """The total time of one simulation with one weight."""
    path, pattern, rate, weight, seed = job
    building = Building.from_file(path)
    building.seed = seed
    duration_s = 60 * COUNT / (rate * len(building.elevators))
    requests = RequestGenerator(building, pattern).generate(COUNT, duration_s)
    simulator = Simulator(building, requests, BusyCostAllocator(weight))
    simulator.run()
    return simulator.total_waiting_time()


def learn_busy_weights(path, pool):
    """Try every weight in every kind of traffic, and keep the best one."""
    result = {}
    for pattern in PATTERNS:
        result[pattern] = []
        for rate in RATES:
            totals = {}
            for weight in WEIGHTS:
                jobs = [(path, pattern, rate, weight, seed) for seed in SEEDS]
                totals[weight] = sum(pool.map(total_time, jobs))
            best = min(totals, key=totals.get)
            result[pattern].append(best)
            print(
                f"{pattern}, rate {rate}: best weight {best} "
                f"({totals[best] / totals[0] - 1:+.1%})",
                flush=True,
            )
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("building", help="building JSON file")
    path = parser.parse_args().building

    with Pool() as pool:
        model = {
            "trip_chances": learn_trip_chances(path),
            "rates": RATES,
            "busy_weights": learn_busy_weights(path, pool),
        }
    with open(MODEL_PATH, "w", encoding="utf-8") as file:
        json.dump(model, file, indent=2)
    print("Saved the model")


if __name__ == "__main__":
    main()
