"""Compares our method with the nearest elevator, on many request lists.

Example:
    python3 -m examples.compare_methods
"""

from elevator_system.allocator import LocalAllocator, NearestAllocator
from elevator_system.generator import PATTERNS, RequestGenerator
from elevator_system.models import Building
from elevator_system.simulator import Simulator

LISTS = 20  # request lists for each pattern
COUNT = 100  # passengers in each list
DURATION_S = 600


def simulate(allocator, pattern, seed):
    """Return the total time and the longest time of one simulation."""
    building = Building.from_file("config/building.json")
    building.seed = seed
    requests = RequestGenerator(building, pattern).generate(COUNT, DURATION_S)
    simulator = Simulator(building, requests, allocator)
    simulator.run()
    return simulator.total_waiting_time(), max(simulator.waiting_times.values())


def average(values):
    return sum(values) / len(values)


def main():
    print(
        "| Pattern | Nearest (s) | Ours (s) | Change | Ours better "
        "| Longest, nearest (s) | Longest, ours (s) |"
    )
    print("|---|---|---|---|---|---|---|")
    for pattern in PATTERNS:
        nearest = [
            simulate(NearestAllocator(), pattern, seed) for seed in range(1, LISTS + 1)
        ]
        ours = [
            simulate(LocalAllocator(), pattern, seed) for seed in range(1, LISTS + 1)
        ]
        a = average([total for total, _ in nearest])
        b = average([total for total, _ in ours])
        better = sum(o[0] < n[0] for o, n in zip(ours, nearest))
        print(
            f"| {pattern} | {a:.0f} | {b:.0f} | {(b - a) / a:+.0%} | {better} of {LISTS} "
            f"| {average([m for _, m in nearest]):.0f} | {average([m for _, m in ours]):.0f} |"
        )


if __name__ == "__main__":
    main()
