"""The GUI: runs the simulation in Python and shows it in the browser.

Example:
    python3 -m elevator_system.gui
"""

import copy
import json
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

from .__main__ import METHODS, load_requests
from .generator import RequestGenerator
from .models import Building
from .simulator import Simulator

BUILDING_FILE = "config/building.json"
REQUESTS_FILE = "data/requests.csv"
PORT = 8000
MAX_FLOORS = 40
MAX_ELEVATORS = 8
STEPS_PER_FRAME = 2  # save the elevators' positions every 0.2 seconds


def change_size(data, floors, elevators):
    """Return a copy of the building JSON with another number of floors and elevators."""
    data = copy.deepcopy(data)
    building = data["building"]
    originals = building["elevators"]
    all_floors = {"min": 0, "max": floors - 1}

    building["floors"] = all_floors
    building["elevators"] = []
    for i in range(elevators):
        elevator = copy.deepcopy(originals[i % len(originals)])
        elevator["id"] = "ABCDEFGH"[i]
        elevator["floors"] = all_floors
        # Spread the elevators between the lowest and the highest floor
        elevator["initial_floor"] = round(i * (floors - 1) / max(1, elevators - 1))
        building["elevators"].append(elevator)
    return data


def run_simulation(floors=None, elevators=None, method="ours"):
    """Run one simulation and return everything the page needs to show it.

    Without a new size, it uses our own building and request files.
    """
    with open(BUILDING_FILE, encoding="utf-8") as file:
        data = json.load(file)
    building = Building(data)
    floors = floors or len(building.floors)
    elevators = elevators or len(building.elevators)

    if (floors, elevators) == (len(building.floors), len(building.elevators)):
        requests = load_requests(REQUESTS_FILE)
    else:
        building = Building(change_size(data, floors, elevators))
        requests = RequestGenerator(building).generate(100, 600)

    simulator = Simulator(building, requests, METHODS[method]())
    frames = [[] for _ in building.elevators]
    save_frame(building, frames)
    while not simulator.is_finished():
        simulator.step()
        if simulator.steps % STEPS_PER_FRAME == 0:
            save_frame(building, frames)
    save_frame(building, frames)

    return {
        "floors": floors,
        "elevators": elevators,
        "method": method,
        "end": simulator.time_s,
        "frames": frames,
        "people": list_people(simulator, building),
    }


def save_frame(building, frames):
    """Remember where every elevator is now, and if its door is working."""
    for elevator, frame in zip(building.elevators, frames):
        frame.append(
            [
                round(elevator.position, 3),
                len(elevator.passengers),
                int(elevator.door_action is not None),
            ]
        )


def list_people(simulator, building):
    """Collect the call, pickup and drop-off times of every passenger."""
    names = {"ASSIGN": "call", "PICKUP": "pick", "DROPOFF": "drop"}
    numbers = {e.id: i for i, e in enumerate(building.elevators)}
    people = {}
    for request_id, time_s, src, dst, elevator_id, event, _ in simulator.output.rows:
        person = people.setdefault(
            request_id,
            {"id": len(people), "src": src, "dst": dst, "car": numbers[elevator_id]},
        )
        person[names[event]] = float(time_s)
    return list(people.values())


class GuiHandler(SimpleHTTPRequestHandler):
    """Sends the files of the gui folder, and simulation results at /run."""

    def do_GET(self):
        url = urlparse(self.path)
        if url.path != "/run":
            super().do_GET()
            return
        query = parse_qs(url.query)
        try:
            floors = int(query.get("floors", [0])[0])
            elevators = int(query.get("elevators", [0])[0])
            method = query.get("method", ["ours"])[0]
            if floors not in range(MAX_FLOORS + 1) or floors == 1:
                raise ValueError("bad number of floors")
            if elevators not in range(MAX_ELEVATORS + 1) or method not in METHODS:
                raise ValueError("bad elevators or method")
        except ValueError as error:
            self.send_error(400, str(error))
            return

        body = json.dumps(run_simulation(floors, elevators, method)).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        """Do not print a line for every file."""


def main():
    server = ThreadingHTTPServer(
        ("127.0.0.1", PORT), partial(GuiHandler, directory="gui")
    )
    address = f"http://127.0.0.1:{PORT}"
    print(f"The GUI is running at {address}   (press Ctrl+C to stop)")
    webbrowser.open(address)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped")


if __name__ == "__main__":
    main()
