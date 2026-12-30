"""Compares our methods with the method of a paper, on the same passengers.

The paper: I-N. Tsai et al., "Optimization of Elevator Standby Scheduling
Strategy in Smart Buildings", 2025. https://www.mdpi.com/2571-5577/8/5/132

Example (takes a few minutes):
    python3 -m examples.compare_paper
"""

import json

from elevator_system.allocator import ClosestCarAllocator, LocalAllocator
from elevator_system.generator import PATTERNS, RequestGenerator
from elevator_system.gui import change_size
from elevator_system.models import Building
from elevator_system.simulator import Simulator
from elevator_system.standby import PatternStandby, SpreadStandby

SEEDS = range(101, 111)  # 10 request lists for each pattern
COUNT = 100  # passengers in each list

# name: (allocator, standby)
METHODS = {
    "Closest car (paper's baseline)": (ClosestCarAllocator, None),
    "Closest car + standby (paper)": (ClosestCarAllocator, PatternStandby),
    "Ours": (LocalAllocator, None),
    "Ours + paper's standby": (LocalAllocator, PatternStandby),
    "Ours + our standby": (LocalAllocator, SpreadStandby),
}

# name: (floors, elevators, speed in floors/s or None for our own, seconds)
SCENARIOS = {
    "Paper's building 1: 10 floors, 2 elevators": (10, 2, 0.2, 7200),
    "Paper's building 2: 20 floors, 4 elevators": (20, 4, 0.2, 7200),
    "Our building, light traffic": (12, 3, None, 3600),
    "Our building, heavy traffic": (12, 3, None, 600),
}


def load_scenario(floors, elevators, speed):
    with open("config/building.json", encoding="utf-8") as file:
        data = json.load(file)
    if speed is None:
        return data
    data = change_size(data, floors, elevators)
    for elevator in data["building"]["elevators"]:
        elevator["max_speed_floors_per_s"] = speed
        elevator["max_persons"] = 8
        elevator["max_weight_kg"] = 640
    return data


def simulate(data, method, pattern, seed, duration_s):
    """Return the averages: wait until pickup, time until arrival, floors travelled."""
    allocator, standby = METHODS[method]
    building = Building(data)
    building.seed = seed
    requests = RequestGenerator(building, pattern).generate(COUNT, duration_s)
    simulator = Simulator(building, requests, allocator(), standby and standby())
    travelled = 0
    while not simulator.is_finished():
        before = [e.position for e in building.elevators]
        simulator.step()
        travelled += sum(
            abs(e.position - p) for e, p in zip(building.elevators, before)
        )
    calls = {r.request_id: r.time_s for r in requests}
    pickups = [
        float(row[1]) - calls[row[0]]
        for row in simulator.output.rows
        if row[5] == "PICKUP"
    ]
    return sum(pickups) / COUNT, simulator.total_waiting_time() / COUNT, travelled


def main():
    for scenario, (floors, elevators, speed, duration_s) in SCENARIOS.items():
        data = load_scenario(floors, elevators, speed)
        print(f"\n### {scenario}\n")
        print(
            "| Method | Until pickup (s) | Change | Until arrival (s) | Change | Floors travelled |"
        )
        print("|---|---|---|---|---|---|")
        first = None
        for method in METHODS:
            runs = [
                simulate(data, method, pattern, seed, duration_s)
                for pattern in PATTERNS
                for seed in SEEDS
            ]
            wait, total, travelled = (sum(values) / len(runs) for values in zip(*runs))
            first = first or (wait, total)
            print(
                f"| {method} | {wait:.1f} | {wait / first[0] - 1:+.0%} "
                f"| {total:.1f} | {total / first[1] - 1:+.0%} | {travelled:.0f} |",
                flush=True,
            )


if __name__ == "__main__":
    main()
