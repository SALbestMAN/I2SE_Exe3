# Results

## Setup

- Building: 12 floors and 3 elevators (`config/building.json`)
- 100 passengers in 10 minutes
- 4 traffic patterns, with 20 different request lists for each one
- All the methods get exactly the same requests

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

## Our method with the AI model

The AI recognizes the traffic and changes how elevators are chosen. See
[Sensors and AI](sensors-and-ai.md). These request lists were not used for
training. The times are averages for one passenger, over 20 lists.

- Quiet, normal and rush hour: 1, 3 and 6 calls per minute for one elevator
- A whole day: the traffic changes from a morning rush to quiet hours, lunch,
  quiet hours and an evening rush

| Traffic            | Nearest (s) | Ours (s) | Ours + AI (s) | AI against ours | Lists better / worse | Pattern recognized |
| ------------------ | ----------- | -------- | ------------- | --------------- | -------------------- | ------------------ |
| quiet, morning     | 22.6        | 17.3     | 17.3          | 0.0%            | 3 / 1                | 95%                |
| quiet, evening     | 24.7        | 17.1     | 17.1          | 0.0%            | 5 / 4                | 92%                |
| quiet, lunch       | 18.2        | 15.2     | 15.2          | 0.0%            | 1 / 4                | 79%                |
| quiet, even        | 17.0        | 14.4     | 14.4          | 0.0%            | 4 / 7                | 95%                |
| normal, morning    | 34.3        | 20.5     | 20.4          | -0.1%           | 7 / 12               | 99%                |
| normal, evening    | 38.2        | 20.9     | 20.5          | -1.9%           | 14 / 6               | 97%                |
| normal, lunch      | 26.4        | 19.1     | 18.6          | -2.6%           | 16 / 4               | 94%                |
| normal, even       | 26.3        | 18.6     | 18.2          | -2.5%           | 15 / 5               | 97%                |
| rush hour, morning | 59.1        | 31.7     | 30.5          | -3.9%           | 16 / 4               | 99%                |
| rush hour, evening | 49.5        | 33.6     | 31.4          | -6.5%           | 18 / 2               | 97%                |
| rush hour, lunch   | 44.7        | 31.8     | 29.6          | -7.1%           | 20 / 0               | 95%                |
| rush hour, even    | 52.0        | 34.7     | 31.8          | -8.4%           | 19 / 1               | 98%                |
| a whole day        | 48.6        | 30.0     | 28.3          | -5.8%           | 20 / 0               | 94%                |

To repeat the comparison:

    python3 -m examples.compare_ai

## Sensors

One run with `data/requests.csv`, where elevator B has a mechanical problem:

| Time  | What the control center did               |
| ----- | ----------------------------------------- |
| 141 s | B vibrates too much: half speed           |
| 306 s | B is dangerous: it gets no new passengers |

All 100 passengers arrived. The total time was 3127.4 s instead of 2492.2 s,
because the building continued with two elevators.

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

- Our method had a lower total time than the nearest elevator in all 80
  request lists.
- The improvement is largest in the morning and in the evening. Then most
  trips start or end at the lobby, and choosing the nearest elevator
  sends many passengers to the same elevator.
- The longest time is also shorter on average, although the method
  only tries to reduce the total.
- The AI helps when there is a lot of traffic. In quiet hours it makes no
  difference, because there is usually a free elevator.
- The ESP32 is fast enough for real time: on average it answers in about
  0.05 seconds.

## Limitations

- The method does not know future requests and does not change earlier
  decisions, so it does not always reach the best possible total.
- Only one building was tested in the comparisons with the nearest elevator
  and with the AI. The comparison with the paper uses three buildings.
- The requests are random and were not taken from a real building. The AI was
  trained and tested with the same generator, but with different lists.
