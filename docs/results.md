# Results

## Setup

- Building: 12 floors and 3 elevators (`config/building.json`)
- 100 passengers in 10 minutes
- 4 traffic patterns, with 20 different request lists for each one
- Both methods get exactly the same requests

## Our method compared with the nearest elevator

The total is the sum of (arrival time - call time) of all passengers.
The numbers are averages over the 20 lists.

| Pattern | Nearest (s) | Ours (s) | Change | Ours better | Longest, nearest (s) | Longest, ours (s) |
| ------- | ----------- | -------- | ------ | ----------- | -------------------- | ----------------- |
| morning | 3852        | 2121     | -45%   | 20 of 20    | 107                  | 42                |
| evening | 4036        | 2219     | -45%   | 20 of 20    | 117                  | 49                |
| lunch   | 2787        | 2017     | -28%   | 20 of 20    | 79                   | 44                |
| even    | 2953        | 1982     | -33%   | 20 of 20    | 92                   | 49                |

To repeat the comparison:

    python3 -m examples.compare_methods

## Comparison with a research paper

We also implemented the method of a research paper and improved it.
The results are in [Comparison with a paper](paper-comparison.md).

## ESP32

Board: Waveshare ESP32-S3-Zero, connected over WiFi.

| Check                                    | Result                          |
| ---------------------------------------- | ------------------------------- |
| Same answer as Python                    | 800 of 800 requests             |
| Average time for one answer              | 48.4 ms                         |
| Longest time for one answer              | 98.3 ms                         |
| Total time of a simulation               | 2492.2 s, the same as on the PC |
| Total time of a simulation, with standby | 2477.9 s, the same as on the PC |

Half of the 800 requests were tested with our standby method.
The times include sending the message over WiFi and back, so they change
a little between runs.

To repeat the check, with the address of the ESP32:

    python3 -m examples.compare_esp32 ADDRESS

## Conclusions

- Our method had a lower total time in all 80 request lists.
- The improvement is largest in the morning and in the evening. Then most
  trips start or end at the lobby, and choosing the nearest elevator
  sends many passengers to the same elevator.
- The longest time is also shorter on average, although the method
  only tries to reduce the total.
- The ESP32 is fast enough for real time: on average it answers in about
  0.05 seconds.

## Limitations

- The method does not know future requests and does not change earlier
  decisions, so it does not always reach the best possible total.
- Only one building was tested in the comparison with the nearest elevator.
  The comparison with the paper uses three buildings.
- The requests are random and were not taken from a real building.
