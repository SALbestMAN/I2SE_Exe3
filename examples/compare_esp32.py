"""Sends real requests to the ESP32 and to Python, and compares the answers.

Example:
    python3 -m examples.compare_esp32 192.168.0.153
"""

import sys
import time

from elevator_system.allocator import Allocator, LocalAllocator
from elevator_system.esp32_allocator import Esp32Allocator
from elevator_system.generator import PATTERNS, RequestGenerator
from elevator_system.models import Building
from elevator_system.simulator import Simulator
from elevator_system.standby import SpreadStandby


class CompareAllocator(Allocator):
    """Asks both sides about every request."""

    def __init__(self, address):
        self.esp32 = Esp32Allocator(address)
        self.esp32.connect()
        self.python = LocalAllocator()
        self.same = 0
        self.times_ms = []

    def choose(self, request, elevators):
        start = time.perf_counter()
        answer = self.esp32.choose(request, elevators)
        self.times_ms.append((time.perf_counter() - start) * 1000)

        expected = self.python.choose(request, elevators)
        if answer == expected:
            self.same += 1
        else:
            print(f"Different! {request.request_id}: ESP32 {answer}, Python {expected}")
        return expected


def main():
    if len(sys.argv) != 2:
        sys.exit("Write the address of the ESP32, such as 192.168.0.153")
    allocator = CompareAllocator(sys.argv[1])
    for pattern in PATTERNS:
        for standby, duration_s in ((None, 600), (SpreadStandby(), 3600)):
            building = Building.from_file("config/building.json")
            requests = RequestGenerator(building, pattern).generate(100, duration_s)
            Simulator(building, requests, allocator, standby).run()
        print(f"{pattern}: done")

    times = allocator.times_ms
    print(f"Same answer:  {allocator.same} of {len(times)}")
    print(f"Average time: {sum(times) / len(times):.1f} ms")
    print(f"Longest time: {max(times):.1f} ms")


if __name__ == "__main__":
    main()
