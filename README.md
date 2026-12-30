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
