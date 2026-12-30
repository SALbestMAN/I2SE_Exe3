# Smart Elevator System (Ex3)

## 1. The optimization problem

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

## 2. High-level design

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

- **Config:** loads the building and elevator parameters.
- **Request Generator:** creates the time-based request list.
- **Simulator:** advances time, moves the elevators, and handles
  passengers getting on and off.
- **Allocator:** chooses an elevator for each request. It is separate
  from the simulator, so it can run on the PC or on the ESP32.
- **Output:** writes the results and computes the total waiting time.
- **GUI:** shows the elevators and passengers during the simulation.
