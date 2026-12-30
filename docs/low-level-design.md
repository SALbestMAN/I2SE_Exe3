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
    Allocator <|-- Esp32Allocator
    Building "1" *-- "many" Elevator
    Simulator --> Building
    Simulator --> Allocator
    Simulator --> OutputWriter
    Simulator --> SimulatorView
    RequestGenerator --> Building
    RequestGenerator ..> Request
    Simulator ..> Request
```

## Classes

### Request

One passenger call.

- Data: `request_id`, `time_s`, `src`, `dst`
- `direction()`: returns up or down

### Elevator

One elevator and its current state.

- Fixed data: `id`, `floors`, `max_persons`, `max_weight_kg`, speed,
  acceleration, door times, boarding time
- State: `position`, `direction`, `passengers`, `stops`
- `can_serve(src, dst)`: does it stop at both floors?
- `is_full()`: has it reached its capacity?
- `add_request(request)`: adds the pickup and drop-off to its stops
- `step(dt)`: advances the elevator by `dt` seconds

### Building

The floors and the elevators.

- Data: `name`, `floors`, `lobby_floor`, `elevators`
- `from_file(path)`: creates a building from the JSON file
- `get_elevator(elevator_id)`: returns one elevator

### RequestGenerator

Creates a random request list for a building.

- `generate(count, duration_s)`: returns requests ordered by time
- `save(path, requests)`: writes the list to a CSV file

### Allocator (abstract)

- `choose(request, elevators)`: returns the ID of the chosen elevator

### LocalAllocator (extends Allocator)

Our allocation method, calculated on the PC.
See [Allocation method](allocation-method.md).

### NearestAllocator (extends Allocator)

Baseline: chooses the elevator closest to the source floor.

### Esp32Allocator (extends Allocator)

Sends the request to the ESP32 and returns its answer.

- `connect(address)`: opens the connection to the ESP32

### Simulator

Runs the simulation.

- Created with: `building`, `requests`, `allocator`
- `step(dt)`: handles new requests and moves all elevators
- `run()`: repeats `step` until all passengers have arrived
- `total_waiting_time()`: sum of (arrival time - call time)

### OutputWriter

- `record(event, time_s, request, elevator_id, floor)`: saves one event:
  assign, pickup or drop-off
- `save(path)`: writes all events to a CSV file

### SimulatorView

- `draw(building, time_s)`: draws the current state

## Design principles

- **Abstraction and polymorphism:** the Simulator only knows the
  `Allocator` class, so any allocator can be used without changing it.
- **Single responsibility:** each class has one job. For example, the
  Simulator does not draw and does not write files.
