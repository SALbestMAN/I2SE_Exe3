# Simulation parameters

The parameters are stored in `config/building.json`. The field names
follow the format shared by the class. The values are our own.

## General

| Field      | Meaning                                                               |
| ---------- | --------------------------------------------------------------------- |
| `seed`     | Start value for the random numbers. The same seed gives the same run. |
| `building` | The building and its elevators                                        |

## Building

| Field       | Meaning                                                         |
| ----------- | --------------------------------------------------------------- |
| `name`      | Name of the building                                            |
| `floors`    | The floors: a range `{min, max}` or a list such as `[0, 2, 5]`  |
| `metadata`  | Optional information, such as `building_type` and `lobby_floor` |
| `elevators` | List of elevators                                               |

## Elevator

| Field                        | Unit      | Meaning                                                                   |
| ---------------------------- | --------- | ------------------------------------------------------------------------- |
| `id`                         | -         | Unique name of the elevator                                               |
| `floors`                     | -         | The floors it serves                                                      |
| `initial_floor`              | floor     | Where it is when the simulation starts                                    |
| `max_weight_kg`              | kg        | Maximum load                                                              |
| `max_persons`                | persons   | Maximum number of passengers                                              |
| `door_open_s`                | s         | Time to open the door                                                     |
| `door_close_s`               | s         | Time to close the door                                                    |
| `max_speed_floors_per_s`     | floors/s  | Maximum speed                                                             |
| `acceleration_floors_per_s2` | floors/s² | Acceleration and braking                                                  |
| `boarding_time_s`            | s         | Time for one passenger to get on or off: `mean`, `std` (spread) and `min` |

## Assumption

The format has no passenger weight, so we assume 80 kg per passenger.
