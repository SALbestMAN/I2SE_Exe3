# Emergencies

What the elevators do when something dangerous happens (`emergency.py`).

## Rules

| Emergency  | Where the elevators go             | Passengers                                       | The elevators work again                    |
| ---------- | ---------------------------------- | ------------------------------------------------ | ------------------------------------------- |
| Earthquake | The closest floor                  | Leave over the stairs                            | 10 s warning, 50 s shaking, 50 s of checks  |
| Fire       | The lobby                          | Leave the building, or take the stairs           | When the fire is out and the team is down   |
| Tornado    | The lobby, far from the windows    | Stay in the lobby                                | 15 s warning, 48 s, and 15 s of checks      |
| Tsunami    | **Up**, to a floor above the water | Stay on this floor. Others go up over the stairs | 15 s warning, 85 s, and 15 s of checks      |
| Volcano    | The closest floor                  | Stay inside, because of the ash                  | 15 s warning, 75 s, and 15 s of checks      |
| Meteors    | The closest floor                  | Stay inside                                      | 15 s warning, 48 s, and 15 s of checks      |
| Monster    | The closest floor                  | Stay inside                                      | 15 s warning, 95 s, and 15 s of checks      |

The alarm comes some seconds before the danger, and the elevators react to the
alarm. The monster is only for fun.

During an emergency, new calls are not accepted. An elevator that moves in the
wrong direction turns at the closest floor where it can stop. It does not open
the door there.

### Why do the firefighters use an elevator in a fire?

The rule "do not use the elevator" is for the passengers. Firefighters have a
special key. With this key, one elevator works only for them. It brings them to
the floor **below** the fire, and they walk the last floor.

### When our own building falls

In an earthquake, a volcano, meteors or a monster attack, the GUI sometimes makes
our own building fall too (`falls=True`). Python decides the time: 24 seconds to
get out of the elevators and the building, and 0.9 seconds for every floor of
stairs. So the building falls during the danger, but only when it is empty. A test
checks both. The elevators work again after
50 seconds of building and the checks.

### Where do the people in the street go?

| Emergency                           | Where to                      | Why                                          |
| ----------------------------------- | ----------------------------- | -------------------------------------------- |
| Earthquake                          | An open place                 | Far from glass and walls. No rush to stairs  |
| Tsunami                             | Up into a building            | Water runs down, so never the underground    |
| Tornado, volcano, meteors, monster  | The underground               | A strong roof above them                     |

Before they run, everybody gets an alert on the phone. In an earthquake most of
them go down and protect their heads. This is only in the picture. The advice for earthquakes follows
[Shinjuku City](https://www.city.shinjuku.lg.jp/anzen/kikikanri01_english03.html).

### Two emergencies at the same time

If one emergency ends while another one is still active, the elevators do not go
back to work. The second one recalls them again until it is over too.

### Counting

People who did not finish their trip are counted alone. They are not a part of
the average time, because they did not reach their destination.

## Try it

    python3 -m elevator_system config/building.json data/requests.csv results/tsunami.csv --emergency tsunami --at 200

In the GUI, the buttons start an event now. With **Random: on**, some events also
happen every day at random times, on a random floor. The page asks Python for the
same day with the event, and goes on from the same second. Everything until this
second stays the same, and a test checks it.

## Limitations

- The times are our choice, to show the idea. They are not from a safety standard.
- Real elevators have more rules and must be approved by an expert.
- Only our own building is a part of the simulation. The damage of the other
  buildings, the rescue teams and the people in the street are only in the picture.
