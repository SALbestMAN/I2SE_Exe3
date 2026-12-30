# Low-level design

## Class diagram

```mermaid
classDiagram
    class Allocator {
        <<abstract>>
        +choose(request, elevators) str
    }
    Allocator <|-- LocalAllocator
    Allocator <|-- NearestAllocator
    Allocator <|-- ClosestCarAllocator
    Allocator <|-- Esp32Allocator
    PatternStandby <|-- SpreadStandby
    Building "1" *-- "many" Elevator
    Simulator --> Building
    Simulator --> Allocator
    Simulator --> PatternStandby : optional
    Simulator --> OutputWriter
    GuiHandler ..> Simulator
    RequestGenerator --> Building
    RequestGenerator ..> Request
    Simulator ..> Request
```

## Classes

### Request (`models.py`)

One passenger call.

- Data: `request_id`, `time_s`, `src`, `dst`
- `direction()`: returns 1 (up) or -1 (down)

### Elevator (`elevator.py`)

One elevator and its current state.

- Fixed data: `id`, `floors`, `max_persons`, `max_weight_kg`,
  `max_speed`, `acceleration`, door times, boarding time
- State: `position`, `speed`, `direction`, `target`, `waiting`,
  `passengers`, `door_action`
- `standby_floor`: where it should wait when it has nothing to do
- `empty_goal`: the floor it is going to now without passengers
- `can_serve(src, dst)`: does it stop at both floors?
- `is_full()`: has it reached its capacity?
- `is_idle()`: does it have nothing to do?
- `add_request(request)`: adds a passenger to pick up
- `step(dt)`: advances the elevator by `dt` seconds and returns the
  pickups and drop-offs that happened

A new passenger can interrupt an empty ride. If the passenger is behind the
elevator, it stops at the next possible floor and then turns.

### Building (`models.py`)

The floors and the elevators.

- Data: `seed`, `name`, `floors`, `lobby_floor`, `elevators`
- `from_file(path)`: creates a building from the JSON file
- `get_elevator(elevator_id)`: returns one elevator
- `can_travel(src, dst)`: is there an elevator that serves both floors?

### RequestGenerator (`generator.py`)

Creates a random request list for a building.

- Created with: `building`, `pattern` (morning, evening, lunch or even)
- `generate(count, duration_s)`: returns requests ordered by time
- `save(path, requests)`: writes the list to a CSV file

### Allocator (`allocator.py`, abstract)

- `choose(request, elevators)`: returns the ID of the chosen elevator

### LocalAllocator (extends Allocator)

Our allocation method, calculated on the PC.
See [Allocation method](allocation-method.md).

- `cost(request, elevator)`: how much the request adds to the total time

### NearestAllocator (extends Allocator)

Baseline: chooses the elevator closest to the source floor.

### ClosestCarAllocator (extends Allocator)

The baseline of the paper: the closest idle elevator. If all are busy, the
one with the shortest queue.

### Esp32Allocator (`esp32_allocator.py`, extends Allocator)

Sends the request to the ESP32 and returns its answer.

- Created with: the address of the ESP32
- `connect()`: checks that the ESP32 answers and runs the right program

### PatternStandby (`standby.py`)

The paper's method for choosing where an empty elevator waits.
See [Comparison with a paper](paper-comparison.md).

- `record(request)`: remembers where a passenger called from
- `update(time_s, elevators)`: sends every elevator that is idle for long
  enough to a waiting floor
- `choose_floor(time_s, elevator)`: returns the best waiting floor

### SpreadStandby (extends PatternStandby)

Our improvement. It also looks at where the other empty elevators wait, and
plans again after every new call.

### Simulator (`simulator.py`)

Runs the simulation.

- Created with: `building`, `requests`, `allocator`, and an optional `standby`
- `step()`: handles new requests and moves all elevators by 0.1 seconds
- `run()`: repeats `step` until all passengers have arrived
- `is_finished()`: have all passengers arrived?
- `total_waiting_time()`: sum of (arrival time - call time)

### OutputWriter (`output.py`)

- `record(event, time_s, request, elevator_id, floor)`: saves one event:
  ASSIGN, PICKUP or DROPOFF
- `save(path)`: writes all events to a CSV file

### GUI (`gui.py` and the `gui` folder)

- `run_simulation(floors, elevators, method)`: runs a simulation and
  returns the elevators' positions and the passengers' times
- `GuiHandler`: a small local web server. It sends the page to the
  browser, and the results of `run_simulation` as JSON
- `gui/app.js`: draws the results in the browser. It does not calculate
  the simulation

## Design principles

- **Abstraction and polymorphism:** the Simulator only knows the
  `Allocator` class, so any allocator can be used without changing it.
- **Inheritance:** `SpreadStandby` reuses the paper's method and changes only
  the parts that we improved.
- **Single responsibility:** each class has one job. For example, the
  Simulator does not draw and does not write files.
- **Separation of the GUI:** the Simulator does not know that the GUI
  exists, so the GUI can be replaced without changing the Simulator.
