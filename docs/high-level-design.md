# High-level design

The system is divided into the following components:

```mermaid
flowchart LR
    C[Config JSON] --> G[Request Generator]
    C --> S[Simulator]
    G -->|requests| S
    S -->|request + elevator states| A{Allocator}
    A -->|elevator ID| S
    A -.- P[Runs on the PC]
    A -.- E[Runs on the ESP32, over WiFi]
    M[AI traffic model] -->|weight| A
    S -->|calls + empty elevators| B[Standby, optional]
    B -->|waiting floors| S
    S -->|sensor readings| K[Control center, optional]
    K -->|slow down, stop service| S
    X[Emergency, optional] -->|recall, release| S
    S --> O[Output file]
    S --> U[GUI]
```

## Components

- **Config:** loads the building and elevator parameters.
- **Request Generator:** creates the time-based request list.
- **Simulator:** advances time, moves the elevators, and handles
  passengers getting on and off.
- **Allocator:** chooses an elevator for each request.
- **AI traffic model (optional):** recognizes the traffic and tells the
  Allocator how expensive a busy elevator is now.
  See [Sensors and AI](sensors-and-ai.md).
- **Standby (optional):** chooses where empty elevators wait for the next
  passengers. See [Comparison with a paper](paper-comparison.md).
- **Control center (optional):** reads the sensors of all the elevators and
  reacts to problems. See [Sensors and AI](sensors-and-ai.md).
- **Emergency (optional):** brings everybody out of the elevators in an
  earthquake or a fire. See [Emergencies](emergencies.md).
- **Output:** writes the allocations and the elevator stops to a file.
- **GUI:** shows the elevators and passengers of a simulation.

## Main design decision

The Allocator is separate from the Simulator. The Simulator sends a
request and the elevator states, and gets back an elevator ID. It does
not need to know whether the answer came from the PC or from the ESP32,
so we can switch between them without changing the Simulator.

The Standby and the Control center are separate too, so every allocator can
run with them or without them.

## Flow of one request

1. A passenger's request arrives at its call time.
2. The Simulator sends it to the Allocator with the elevator states.
3. The Allocator returns the ID of the chosen elevator.
4. The elevator picks up the passenger and takes them to the destination.
5. The Output records the allocation and each stop.

When an elevator has no passengers, the Standby part can send it to a floor
where new passengers are expected.
