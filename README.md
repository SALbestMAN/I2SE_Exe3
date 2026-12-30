# Smart Elevator System (Ex3)

A system that chooses the best elevator for each passenger request,
in order to minimize the total waiting time.

## Problem definition

**Input:** a building with N floors, M elevators (each with its own
speed, capacity and position), and requests that arrive over time.
Each request has a call time, a source floor and a destination floor.

**Decision:** for each request, choose which elevator will serve it.

**Constraints:**

- The decision is made immediately (online), without knowing future requests.
- An elevator never carries more passengers than its capacity.
- A passenger is picked up at the source before being dropped off
  at the destination.

**Objective:** minimize the total waiting time of all passengers:

    minimize  sum over all requests of (arrival time - call time)

Arrival time is when the passenger reaches the destination floor.

## Scope of work

**In scope:**

- Simulation parameters in the JSON format agreed on by the class
- Automatic generator of time-based requests
- Elevator allocation method
- Building simulator with a GUI
- Output file with the allocations and elevator stops
- Allocation method running on an ESP32, connected over WiFi or BLE
- Tests and a short summary of the results

**Out of scope:**

- Controlling real elevators, motors or doors
- Real sensors (their values are simulated)

## How to run

Python 3 is required. No packages need to be installed.
Run the commands from the main folder of the project.

Create a request list:

    python3 -m elevator_system.generator config/building.json data/requests.csv --pattern morning

Run a simulation and save the results:

    python3 -m elevator_system config/building.json data/requests.csv results/ours.csv --method ours
    python3 -m elevator_system config/building.json data/requests.csv results/nearest.csv --method nearest

Open the GUI in the browser:

    python3 -m elevator_system.gui

## Documents

- [High-level design](docs/high-level-design.md)
- [Low-level design](docs/low-level-design.md)
- [Allocation method](docs/allocation-method.md)
- [Simulation parameters](docs/simulation-parameters.md)

## Credits

- The images of the GUI were rendered with Blender.
- The people are based on the MakeHuman base mesh (CC0).
- AI (Claude) was used for help with the design, the code and the images.
