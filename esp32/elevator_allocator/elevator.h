// The same rules as elevator_system/elevator.py and allocator.py, in C++.
// It uses "double" so that the results are exactly the same as in Python.
#pragma once
#include <math.h>
#include <vector>

struct Passenger {
  int number;     // tells the passengers apart
  int src;
  int dst;
  int direction() const { return dst > src ? 1 : -1; }
};

enum DoorAction { DOOR_NONE, DOOR_OPEN, DOOR_EXIT, DOOR_BOARD, DOOR_CLOSE };

class Elevator {
 public:
  // Fixed data
  int capacity;
  double doorOpenS, doorCloseS, boardingS;
  double maxSpeed, acceleration;
  std::vector<int> floors;

  // State
  double position, speed;
  int direction;
  bool hasTarget;
  int target;
  int emptyGoal;      // where it is going without passengers
  std::vector<Passenger> waiting, inside;
  DoorAction doorAction;
  int doorPassenger;
  double doorTimeLeft;

  // Advance by dt seconds. Returns true if a passenger was dropped off.
  bool step(double dt) {
    if (doorAction != DOOR_NONE) return stepDoors(dt);
    chooseTarget();
    if (!hasTarget) {
      stopEmptyElevator(dt);
      return false;
    }
    if (target == position) {
      startDoor(DOOR_OPEN, -1, doorOpenS);
      return stepDoors(dt);
    }
    move(dt);
    return false;
  }

 private:
  bool isFull() const { return (int)inside.size() >= capacity; }

  double distanceAhead(int floor) const { return (floor - position) * direction; }

  bool canStopAt(int floor) const {
    if (hasTarget && floor == target && speed > 0) return true;
    return distanceAhead(floor) >= speed * speed / (2 * acceleration);
  }

  void turnIfNeeded() {
    bool workAhead = !inside.empty();
    for (const Passenger& p : waiting) {
      if (distanceAhead(p.src) > 0) workAhead = true;
      if (p.src == position && p.direction() == direction) workAhead = true;
    }
    if (!waiting.empty() && !workAhead) direction = -direction;
  }

  void chooseTarget() {
    if (speed == 0) turnIfNeeded();
    bool found = false;
    int best = 0;

    // First choice: the nearest stop on the way, in the current direction
    for (const Passenger& p : inside)
      if (canStopAt(p.dst) && (!found || distanceAhead(p.dst) < distanceAhead(best))) {
        best = p.dst;
        found = true;
      }
    if (!isFull())
      for (const Passenger& p : waiting)
        if (p.direction() == direction && canStopAt(p.src) &&
            (!found || distanceAhead(p.src) < distanceAhead(best))) {
          best = p.src;
          found = true;
        }

    // Otherwise: the farthest passenger who wants the other direction
    if (!found)
      for (const Passenger& p : waiting)
        if (canStopAt(p.src) && (!found || distanceAhead(p.src) > distanceAhead(best))) {
          best = p.src;
          found = true;
        }
    hasTarget = found;
    target = best;
  }

  // It was moving without passengers, and the new passenger is behind it:
  // stop at the next possible floor. After that it can turn.
  void stopEmptyElevator(double dt) {
    if (speed == 0) return;
    int best = emptyGoal;
    for (int f : floors)
      if (canStopAt(f) && distanceAhead(f) < distanceAhead(best)) best = f;
    emptyGoal = best;
    driveTo(emptyGoal, dt);
  }

  void move(double dt) {
    if (driveTo(target, dt)) startDoor(DOOR_OPEN, -1, doorOpenS);
  }

  // Move for dt seconds. Returns true if the elevator arrived.
  bool driveTo(int floor, double dt) {
    double distance = distanceAhead(floor);
    speed = fmin(fmin(speed + acceleration * dt, maxSpeed), sqrt(2 * acceleration * distance));
    if (speed * dt >= distance) {   // arrived
      position = floor;
      speed = 0;
      return true;
    }
    position += direction * speed * dt;
    return false;
  }

  void startDoor(DoorAction action, int passenger, double duration) {
    doorAction = action;
    doorPassenger = passenger;
    doorTimeLeft = duration;
  }

  bool stepDoors(double dt) {
    doorTimeLeft -= dt;
    if (doorTimeLeft > 1e-9) return false;

    bool droppedOff = false;
    if (doorAction == DOOR_EXIT) {
      take(inside, doorPassenger);
      droppedOff = true;
    } else if (doorAction == DOOR_BOARD) {
      inside.push_back(take(waiting, doorPassenger));
    }
    if (doorAction == DOOR_CLOSE) doorAction = DOOR_NONE;
    else nextDoorAction();
    return droppedOff;
  }

  // First everybody gets off, then people get on, then the door closes
  void nextDoorAction() {
    for (const Passenger& p : inside)
      if (p.dst == position) return startDoor(DOOR_EXIT, p.number, boardingS);
    turnIfNeeded();
    if (!isFull())
      for (const Passenger& p : waiting)
        if (p.src == position && p.direction() == direction)
          return startDoor(DOOR_BOARD, p.number, boardingS);
    startDoor(DOOR_CLOSE, -1, doorCloseS);
  }

  // Remove a passenger from a list and return it
  static Passenger take(std::vector<Passenger>& list, int number) {
    for (size_t i = 0; i < list.size(); i++)
      if (list[i].number == number) {
        Passenger p = list[i];
        list.erase(list.begin() + i);
        return p;
      }
    return Passenger{-1, 0, 0};
  }
};

// Play the future of a copy of the elevator until everybody arrives.
// Returns the sum of the times left for all of its passengers.
inline double dryRun(Elevator elevator) {
  const double DT = 0.1;
  double timeS = 0, total = 0;
  while (!elevator.waiting.empty() || !elevator.inside.empty()) {
    bool droppedOff = elevator.step(DT);
    timeS += DT;
    if (droppedOff) total += timeS;
  }
  return total;
}

// How many seconds the new passenger adds to the total time
inline double cost(const Elevator& elevator, const Passenger& passenger) {
  Elevator withPassenger = elevator;
  withPassenger.waiting.push_back(passenger);
  return dryRun(withPassenger) - dryRun(elevator);
}