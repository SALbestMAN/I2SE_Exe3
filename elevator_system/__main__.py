"""Runs a simulation from the terminal."""

import argparse
import csv

from .allocator import LocalAllocator, NearestAllocator
from .models import Building, Request
from .simulator import Simulator

METHODS = {"ours": LocalAllocator, "nearest": NearestAllocator}


def load_requests(path):
    """Read the request list from a CSV file."""
    with open(path, newline="", encoding="utf-8") as file:
        return [
            Request(
                row["request_id"],
                float(row["time_s"]),
                int(row["src"]),
                int(row["dst"]),
            )
            for row in csv.DictReader(file)
        ]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("building", help="building JSON file")
    parser.add_argument("requests", help="requests CSV file")
    parser.add_argument("output", help="results CSV file to create")
    parser.add_argument("--method", choices=METHODS, default="ours")
    args = parser.parse_args()

    simulator = Simulator(
        Building.from_file(args.building),
        load_requests(args.requests),
        METHODS[args.method](),
    )
    simulator.run()
    simulator.output.save(args.output)

    times = simulator.waiting_times.values()
    print(f"Method:  {args.method}")
    print(f"Total:   {sum(times):.1f} s")
    if times:
        print(f"Average: {sum(times) / len(times):.1f} s")
        print(f"Longest: {max(times):.1f} s")


if __name__ == "__main__":
    main()
