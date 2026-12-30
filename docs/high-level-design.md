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
    A -.- E[Runs on the ESP32, over WiFi or BLE]
    S --> O[Output file]
    S --> U[GUI]
```

## Components

- **Config:** loads the building and elevator parameters.
- **Request Generator:** creates the time-based request list.
- **Simulator:** advances time, moves the elevators, and handles
  passengers getting on and off.
- **Allocator:** chooses an elevator for each request.
- **Output:** writes the results and computes the total waiting time.
- **GUI:** shows the elevators and passengers during the simulation.

## Main design decision

The Allocator is separate from the Simulator. The Simulator sends a
request and the elevator states, and gets back an elevator ID. It does
not need to know whether the answer came from the PC or from the ESP32,
so we can switch between them without changing the Simulator.

## Flow of one request

1. A passenger's request arrives at its call time.
2. The Simulator sends it to the Allocator with the elevator states.
3. The Allocator returns the ID of the chosen elevator.
4. The elevator picks up the passenger and takes them to the destination.
5. The Output records the allocation and each stop.
