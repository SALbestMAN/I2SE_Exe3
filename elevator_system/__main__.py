"""Runs a simulation from the terminal."""

import argparse
import csv

from .allocator import ClosestCarAllocator, LocalAllocator, NearestAllocator
from .emergency import EMERGENCIES
from .esp32_allocator import Esp32Allocator
from .models import Building, Request
from .sensors import ControlCenter, RepairTeam
from .simulator import Simulator
from .standby import PatternStandby, SpreadStandby
from .traffic_ai import AiAllocator

METHODS = {
    "ours": LocalAllocator,
    "nearest": NearestAllocator,
    "closest-car": ClosestCarAllocator,
}
STANDBY = {"none": lambda: None, "paper": PatternStandby, "spread": SpreadStandby}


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
    parser.add_argument("--method", choices=[*METHODS, "ai", "esp32"], default="ours")
    parser.add_argument(
        "--standby", choices=STANDBY, default="none", help="where empty elevators wait"
    )
    parser.add_argument("--address", help="address of the ESP32, such as 192.168.0.153")
    parser.add_argument(
        "--sensors",
        metavar="FOLDER",
        help="simulate the sensors and save their readings in this folder",
    )
    parser.add_argument(
        "--worn", metavar="ID", help="an elevator with a mechanical problem"
    )
    parser.add_argument(
        "--repair", action="store_true", help="technicians repair a stopped elevator"
    )
    parser.add_argument("--emergency", choices=EMERGENCIES)
    parser.add_argument(
        "--at", type=float, default=120, help="when the emergency starts, in seconds"
    )
    args = parser.parse_args()
    if args.worn and not args.sensors:
        parser.error("--worn also needs --sensors")

    building = Building.from_file(args.building)
    if args.method == "esp32":
        if not args.address:
            parser.error("--method esp32 also needs --address")
        allocator = Esp32Allocator(args.address)
        allocator.connect()
    elif args.method == "ai":
        allocator = AiAllocator(building.lobby_floor)
    else:
        allocator = METHODS[args.method]()

    if args.worn and args.worn not in [e.id for e in building.elevators]:
        parser.error(f"there is no elevator {args.worn}")
    team = RepairTeam(building.lobby_floor) if args.repair else None
    control = ControlCenter(building, args.worn, team) if args.sensors else None
    emergencies = []
    if args.emergency:
        emergencies.append(EMERGENCIES[args.emergency](building, args.at))
    simulator = Simulator(
        building,
        load_requests(args.requests),
        allocator,
        STANDBY[args.standby](),
        control,
        emergencies,
    )
    simulator.run()
    simulator.output.save(args.output)

    times = simulator.waiting_times.values()
    print(f"Method:  {args.method}, standby: {args.standby}")
    print(f"Total:   {sum(times):.1f} s")
    if times:
        print(f"Average: {sum(times) / len(times):.1f} s")
        print(f"Longest: {max(times):.1f} s")
    for e in emergencies:
        print(f"Did not finish the trip: {len(e.evacuated)} passengers")
        print(f"Elevators work again after {e.end_s - e.start_s:.1f} s")
    if control:
        control.save(args.sensors)
        print(
            f"Sensors: {len(control.readings)} readings, {len(control.alerts)} alerts"
        )


if __name__ == "__main__":
    main()
