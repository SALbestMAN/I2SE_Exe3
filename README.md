<p align="right">
  <img src="https://github.com/user-attachments/assets/ddbb6961-2f80-4a1b-a36d-208701f05dec" width="170"/>
</p>

# I2SE Exercise 3 - End-to-End design of a smart elevator system

A system that chooses the best elevator for each passenger request,
in order to minimize the total waiting time.

<img src="docs/images/city.gif" width="100%" alt="The building with 3 elevators in the 3D city">

**Main results**

- Compared with choosing the nearest elevator, our method reduced the total
  waiting time by 28% to 45%, depending on the traffic. See [Results](docs/results.md).
- An AI model that recognizes the traffic reduced it by another 4% to 8% in
  rush hour. See [Sensors and AI](docs/sensors-and-ai.md).
- We implemented the method of a research paper (2025) in our simulator and
  improved it. With the same passengers, our version had a lower waiting time
  in all four scenarios. See [Comparison with a paper](docs/paper-comparison.md).
- Our basic method gave the same answers on the PC and on a real ESP32
  (800 of 800 requests).

## Problem definition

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

## Scope of work

**In scope:**

- Simulation parameters in the JSON format agreed on by the class
- Automatic generator of time-based requests
- Elevator allocation method
- AI model that adapts the allocation to the traffic
- Simulated sensors and a control center that reacts to problems
- Emergency rules (earthquake, fire, tornado, tsunami, volcano, meteors) and repair of a
  broken elevator
- Building simulator with a GUI
- Output file with the allocations and elevator stops
- Allocation method running on an ESP32, connected over WiFi
- Comparison with the method of a research paper
- Tests and a short summary of the results

**Out of scope:**

- Controlling real elevators, motors or doors
- Real sensors

## Smart elevator features

| Feature                          | In this project                                                                                                                                                                                      |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Destination dispatch             | Every request includes the destination floor, and passengers with similar trips are usually grouped, because sharing a ride adds little time.                                                        |
| Sensors and real-time monitoring | Simulated sensors for speed, position, weight, vibration and door obstructions. A control center reads them and reacts (`--sensors`).                                                                |
| AI and traffic algorithms        | A trained model recognizes the kind of traffic and the rush hour, and changes how elevators are chosen (`--method ai`). Empty elevators wait where new passengers are expected (`--standby spread`). |

## How to run

Python 3 is required. No packages need to be installed.
Run the commands from the main folder of the project.

Create a request list:

    python3 -m elevator_system.generator config/building.json data/requests.csv --pattern morning

Run a simulation and save the results:

    python3 -m elevator_system config/building.json data/requests.csv results/ours.csv
    python3 -m elevator_system config/building.json data/requests.csv results/ai.csv --method ai --standby spread

Options:

- `--method`: `ours` (default), `ai`, `nearest`, `closest-car` (the paper's
  baseline) or `esp32`
- `--standby`: `none` (default), `paper` or `spread` (our version)
- `--sensors FOLDER`: simulate the sensors and save their readings and alerts
- `--worn ID`: an elevator with a mechanical problem, together with `--sensors`
- `--repair`: technicians repair an elevator that stopped, together with `--sensors`
- `--emergency` with `earthquake`, `fire`, `tornado`, `tsunami`, `volcano`,
  `meteors` or `monster`, and `--at SECONDS`

Open the GUI in the browser:

    python3 -m elevator_system.gui

The GUI shows the simulation in a 3D city:

- **Clock:** a whole day of 24 hours. One second is one minute in the city, and
  the traffic changes with the hour. Morning, Lunch, Evening and Night go to
  this hour
- **Method:** Ours, Nearest or AI (with `--standby spread`)
- **Sensors:** live readings and alerts. **Break** gives an elevator a problem
- **What happens now?** Earthquake, Fire, Breakdown, Tornado, Tsunami, Volcano,
  Meteors and Monster start now. **Random** also starts some of them at random times.
  See [Emergencies](docs/emergencies.md)
- **Camera:** choose a view, or use the mouse, the arrow buttons or the keyboard.
  **Elevator** and **Passenger** follow one of them. Press again for the next one
- **Watch the disaster:** only during a disaster. **From the sky** follows it, and
  **Citizen** follows a person on the street

| Keys              | What they do            |
| ----------------- | ----------------------- |
| Arrows or W A S D | Move                    |
| Q and E           | Turn                    |
| R and F           | Up and down             |
| + and -, or wheel | Closer and further away |
| Space             | Pause                   |
| Double click      | Fly to this place       |

- **Sound:** on from the first click, with a button to turn it off

### Pictures

| Passengers in the lobby, with the AI | The city in the morning |
| --- | --- |
| ![Lobby](docs/images/lobby.jpg) | ![Morning](docs/images/morning.jpg) |

| Sensors: elevator B is being repaired | Fire on floor 7 |
| --- | --- |
| ![Sensors](docs/images/sensors.jpg) | ![Fire](docs/images/fire.jpg) |

| Tsunami | Monster |
| --- | --- |
| ![Tsunami](docs/images/tsunami.jpg) | ![Monster](docs/images/monster.jpg) |

It works without the internet. On a slow computer it lowers the picture quality
by itself.

Run the tests and the comparisons:

    python3 -m unittest
    python3 -m examples.compare_methods
    python3 -m examples.compare_ai
    python3 -m examples.compare_paper

Train the AI model again (a few minutes):

    python3 -m elevator_system.train_ai config/building.json

## ESP32

1. In the Arduino IDE, install **esp32** by Espressif Systems (Boards Manager)
   and **ArduinoJson** by Benoit Blanchon (Library Manager).
2. In `esp32/elevator_allocator`, copy `secrets_example.h` to `secrets.h`
   and write the name and password of a 2.4 GHz WiFi network.
3. Open `elevator_allocator.ino`, choose the board and upload.
4. The Serial Monitor shows the address of the ESP32. Use it here:

   ```
   python3 -m examples.compare_esp32 ADDRESS
   python3 -m elevator_system config/building.json data/requests.csv results/esp32.csv --method esp32 --address ADDRESS
   ```

## Documents

- [High-level design](docs/high-level-design.md)
- [Low-level design](docs/low-level-design.md)
- [Allocation method](docs/allocation-method.md)
- [Sensors and AI](docs/sensors-and-ai.md)
- [Emergencies](docs/emergencies.md)
- [Simulation parameters](docs/simulation-parameters.md)
- [Testing strategy](docs/testing-strategy.md)
- [Results](docs/results.md)
- [Comparison with a paper](docs/paper-comparison.md)

## Credits

- The standby method is based on I-N. Tsai et al., _Optimization of Elevator
  Standby Scheduling Strategy in Smart Buildings_, 2025.

- The people are based on the MakeHuman base mesh (CC0).


## Authors

**Solution & Implementation:**
**Salman Batheesh** & **Adi Kassem**
