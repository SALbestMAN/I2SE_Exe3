# Testing strategy

## Goals

1. Every passenger reaches the right floor.
2. The physical limits are never broken (capacity, speed).
3. Our allocation method is better than the baseline.
4. The ESP32 gives the same answers as the PC.
5. The control center reacts to every kind of problem.
6. In an emergency nobody stays in an elevator, and nobody is lost.
7. The AI recognizes the traffic in request lists that it did not see before.

## Levels

### 1. Unit tests

Each part is tested alone, on a small building.

| File                      | What is checked                                                                                      |
| ------------------------- | ---------------------------------------------------------------------------------------------------- |
| `test_elevator.py`        | Stops on the way, changing direction, capacity, speed limit                                          |
| `test_generator.py`       | Valid requests, order by time, same seed gives same list, CSV                                        |
| `test_allocator.py`       | The right elevator is chosen, the real elevators are not changed                                     |
| `test_standby.py`         | Empty elevators go to the busy floor, our version spreads them, a new passenger interrupts them      |
| `test_esp32_allocator.py` | The messages to the ESP32, and a clear error when it does not answer. A local server plays the ESP32 |
| `test_sensors.py`         | Blocked door, too much weight, vibration, speed and position. One strange reading gives no alert     |
| `test_emergency.py`       | The elevators go to the right floor, everybody gets out, and the elevators work again                |
| `test_gui.py`             | The page gets the AI values, the alerts and the right traffic pattern. An event does not change the past. A day has every kind of traffic |
| `test_traffic_ai.py`      | Every pattern is recognized, more calls give a higher weight, old calls are forgotten                |

### 2. System tests

The whole simulation runs from the requests to the output.

| File                 | What is checked                                                                                                         |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `test_simulator.py`  | Every passenger has ASSIGN, PICKUP and DROPOFF in this order, the total matches the output, the results can be repeated |
| `test_standby.py`    | Everybody arrives also when empty elevators move                                                                        |
| `test_sensors.py`    | Everybody arrives also when one elevator goes out of service                                                            |
| `test_emergency.py`  | Everybody arrives or leaves the building. In a tornado the elevators are in the lobby, and in a tsunami they are high. The firefighters stop one floor below the fire. A broken elevator is repaired |
| `test_traffic_ai.py` | Everybody arrives with the AI method                                                                                    |

### 3. Comparison tests

All the methods get exactly the same requests, in four traffic patterns:
morning, evening, lunch and even.

- `examples/compare_methods.py`: our method against the nearest elevator.
  Our total waiting time must be lower.
- `examples/compare_ai.py`: our method with and without the AI. It uses other
  request lists than the training, so the comparison is fair.
- `examples/compare_paper.py`: our method against the method of a paper.
  See [Comparison with a paper](paper-comparison.md).

### 4. ESP32 tests

`examples/compare_esp32.py` sends 800 requests to a real ESP32 and to
`LocalAllocator`, with and without standby, and compares the chosen
elevators. All 800 answers were the same.

### 5. GUI check (manual)

- The clock goes on for 24 hours, and the light and the traffic follow it.
- Changing the number of floors and elevators works.
- Passengers walk out of the elevator and do not jump.
- Morning, Lunch, Evening and Night go to this hour. A fallen building stays fallen.
- With 3x and 10x the cars, the people and the train are also faster.
- Every event starts at once, and nobody jumps to another place.
- After every event the elevators and the city are normal again.
- The keyboard, the arrow buttons and a double click move the camera.
- The sound can be turned on and off.

## Edge cases

- No requests at all
- More passengers than the capacity
- An elevator that does not serve every floor
- A request that no elevator can serve
- A new passenger behind an elevator that is moving without passengers
- A problem in the last elevator that still works

## How to run

    python3 -m unittest
