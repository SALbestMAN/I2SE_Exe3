# Sensors and AI

These two parts add the features "Sensors and Real-Time Monitoring" and
"AI and Traffic Algorithms" from the assignment.

## 1. Sensors and real-time monitoring

Every elevator has five sensors. The control center reads all of them once
per second, and reacts to problems without a person. The door and the weight
are also checked at the moment they matter.

| Sensor    | Problem                            | Reaction                                       |
| --------- | ---------------------------------- | ---------------------------------------------- |
| Door      | Something blocks the closing door  | The door opens again                           |
| Weight    | Too heavy with one more passenger  | This passenger waits for the next ride         |
| Vibration | Average above 40                   | Half speed, call a technician                  |
| Vibration | Average above 70                   | No new passengers until it is repaired         |
| Vibration | 3 readings above 120, one by one   | It broke: no new passengers, without waiting   |
| Speed     | More than 10% above the limit      | Emergency brake, half speed, no new passengers |
| Position  | Outside the floors of the elevator | No new passengers                              |

- The vibration is an average of 10 readings, so one strange reading does
  not stop an elevator.
- The first vibration alert comes early, before the danger. This is a simple
  form of predictive maintenance.
- An elevator stops getting new passengers only if the others can serve all
  of its trips. The passengers it already has still arrive.
- The allocator never chooses an elevator that is out of service.

### Repair

With `--repair`, technicians come to an elevator that is out of service. They
arrive 24 seconds after the call. First the elevator brings its last passengers
to their floors, then it goes to the lobby and opens the door. After 35 seconds
of work it has its normal speed and gets new passengers again.

### Try it

Elevator B has a mechanical problem that grows with time:

    python3 -m elevator_system config/building.json data/requests.csv results/worn.csv --sensors results/worn --worn B

This creates two files in `results/worn`:

- `readings.csv`: position, speed, weight, vibration and door of every
  elevator, once per second
- `alerts.csv`: every problem and the reaction

## 2. AI and traffic algorithms

Our basic method looks only at the passengers who already called. In rush
hour this is not enough: if an elevator is busy for a long time, the **next**
passengers wait more. The AI model adds a price for keeping an elevator busy:

    cost = growth of the total time + weight x growth of the busy time

### How it works

For every new request:

1. Look at the calls of the last 3 minutes.
2. Recognize the traffic (morning, evening, lunch or even) with a naive Bayes
   classifier. It checks how many trips start or end at the lobby.
3. Measure how many calls there are per minute for each elevator.
4. Use the weight that was learned for this traffic.
5. Choose the elevator with the lowest cost.

### Training

`train_ai.py` creates example traffic with our generator. It tries 7 weights
in 16 kinds of traffic, with 24 request lists for each one (2688 simulations).
The best weights are saved in `data/traffic_model.json`:

| Calls per minute for one elevator | 1   | 3   | 5   | 7   |
| --------------------------------- | --- | --- | --- | --- |
| morning                           | 0   | 0   | 0.5 | 1   |
| evening                           | 0   | 0.5 | 1.5 | 2   |
| lunch                             | 0   | 0.5 | 1   | 1.5 |
| even                              | 0   | 1   | 2   | 2   |

The model learned that the price should grow with the traffic.

To train it again (a few minutes):

    python3 -m elevator_system.train_ai config/building.json

The results are in [Results](results.md).

## Limitations

- The sensors are simulated, and we chose the limits ourselves. The vibration
  has its own scale and not a real unit.
- The simulated position, speed and weight have no errors. Real sensors do.
- The AI is a small statistical model and not a neural network. This makes it
  easy to explain and to check.
- The model was trained on one building and on random requests. Another
  building needs new training.
- The AI method runs only on the PC. The ESP32 runs our basic method.
