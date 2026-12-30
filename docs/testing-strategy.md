# Testing strategy

## Goals

1. Every passenger reaches the right floor.
2. The physical limits are never broken (capacity, speed).
3. Our allocation method is better than the baseline.
4. The ESP32 gives the same answers as the PC.

## Levels

### 1. Unit tests

Each class is tested alone, on a small building.

| File                | What is checked                                                  |
| ------------------- | ---------------------------------------------------------------- |
| `test_elevator.py`  | Stops on the way, changing direction, capacity, speed limit      |
| `test_generator.py` | Valid requests, order by time, same seed gives same list, CSV    |
| `test_allocator.py` | The right elevator is chosen, the real elevators are not changed |

### 2. System tests

The whole simulation runs from the requests to the output.

| File                | What is checked                                                                                                         |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `test_simulator.py` | Every passenger has ASSIGN, PICKUP and DROPOFF in this order, the total matches the output, the results can be repeated |

### 3. Comparison tests

Both methods get exactly the same requests, in four traffic patterns:
morning, evening, lunch and even. Our total waiting time must be lower.

### 4. ESP32 tests

The same requests are sent to the ESP32 and to `LocalAllocator`, and the
chosen elevators are compared.

### 5. GUI check (manual)

- The average time is the same as in the terminal.
- Changing the number of floors and elevators works.
- Passengers walk out of the elevator and do not jump.

## Edge cases

- No requests at all
- More passengers than the capacity
- An elevator that does not serve every floor
- A request that no elevator can serve

## How to run

    python3 -m unittest
