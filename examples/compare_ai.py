"""Compares our method with and without the AI model.

The request lists were not used for training.

Example (takes a few minutes):
    python3 -m examples.compare_ai
"""

from multiprocessing import Pool

from elevator_system.allocator import LocalAllocator, NearestAllocator
from elevator_system.generator import PATTERNS, RequestGenerator
from elevator_system.models import Building, Request
from elevator_system.simulator import Simulator
from elevator_system.traffic_ai import AiAllocator

SEEDS = range(1, 21)  # training used 1001 to 1024
COUNT = 100
TRAFFIC = {"quiet": 1, "normal": 3, "rush hour": 6}  # calls per minute for one elevator

# One day in short: (pattern, calls per minute for one elevator, minutes)
DAY = [
    ("morning", 6, 10),
    ("even", 1, 15),
    ("lunch", 5, 10),
    ("even", 1, 15),
    ("evening", 6, 10),
]


def make_building(seed):
    building = Building.from_file("config/building.json")
    building.seed = seed
    return building


def make_list(pattern, rate, seed):
    building = make_building(seed)
    duration_s = 60 * COUNT / (rate * len(building.elevators))
    return RequestGenerator(building, pattern).generate(COUNT, duration_s)


def make_day(seed):
    """The traffic changes during the day. Returns the requests and the real patterns."""
    requests, patterns, start_s = [], {}, 0
    for part, (pattern, rate, minutes) in enumerate(DAY):
        building = make_building(seed * 100 + part)
        count = round(rate * len(building.elevators) * minutes)
        for r in RequestGenerator(building, pattern).generate(count, minutes * 60):
            number = f"P{len(requests) + 1}"
            requests.append(Request(number, start_s + r.time_s, r.src, r.dst))
            patterns[number] = pattern
        start_s += minutes * 60
    return requests, patterns


def simulate(requests, allocator, seed):
    simulator = Simulator(make_building(seed), requests, allocator)
    simulator.run()
    return simulator.total_waiting_time() / len(requests)


class WatchedAi(AiAllocator):
    """Also counts how often the AI recognizes the real pattern."""

    def __init__(self, patterns):
        super().__init__()
        self.patterns = patterns
        self.right = 0

    def choose(self, request, elevators):
        answer = super().choose(request, elevators)
        self.right += self.traffic_now()[0] == self.patterns[request.request_id]
        return answer


def run_job(job):
    """Returns the average times: nearest, ours, AI. Then the recognized share."""
    pattern, rate, seed = job
    if pattern == "day":
        requests, patterns = make_day(seed)
    else:
        requests = make_list(pattern, rate, seed)
        patterns = {r.request_id: pattern for r in requests}
    ai = WatchedAi(patterns)
    return (
        simulate(requests, NearestAllocator(), seed),
        simulate(requests, LocalAllocator(), seed),
        simulate(requests, ai, seed),
        ai.right / len(requests),
    )


def print_row(name, pattern, rate, pool):
    results = pool.map(run_job, [(pattern, rate, seed) for seed in SEEDS])
    nearest, ours, ai, right = [sum(column) / len(results) for column in zip(*results)]
    better = sum(r[2] < r[1] for r in results)
    worse = sum(r[2] > r[1] for r in results)
    print(
        f"| {name} | {nearest:.1f} | {ours:.1f} | {ai:.1f} | {ai / ours - 1:+.1%} "
        f"| {better} / {worse} | {right:.0%} |",
        flush=True,
    )


def main():
    print(
        "| Traffic | Nearest (s) | Ours (s) | Ours + AI (s) | AI against ours "
        "| Lists better / worse | Pattern recognized |"
    )
    print("|---|---|---|---|---|---|---|")
    with Pool() as pool:
        for traffic, rate in TRAFFIC.items():
            for pattern in PATTERNS:
                print_row(f"{traffic}, {pattern}", pattern, rate, pool)
        print_row("a whole day", "day", None, pool)


if __name__ == "__main__":
    main()
