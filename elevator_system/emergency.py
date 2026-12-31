"""What the elevators do in an emergency.

Earthquake, volcano, meteors, monster: every elevator stops at the closest floor.
Tornado:  every elevator goes to the lobby, far from the wind and the glass.
Tsunami:  every elevator goes UP, above the water.
Fire:     every elevator goes to the lobby. People who still wait take the
          stairs. One elevator brings the firefighters to the floor below the
          fire. They have a special key, so it works only for them.
"""


class Emergency:
    """The base class: when it starts, who leaves, and when the service returns."""

    kind = ""

    def __init__(self, building, start_s):
        self.building = building
        self.start_s = start_s
        self.end_s = None  # when the elevators worked again
        self.state = "before"  # "before", "active" or "over"
        self.evacuated = []  # (request, time, floor, elevator id or None)

    def is_active(self):
        return self.state == "active"

    def update(self, time_s):
        """Called in every step of the simulation, before the elevators move."""
        if self.state == "before" and time_s >= self.start_s:
            self.state = "active"
            self.recall_all(self.building.elevators, time_s)
        if self.state == "active":
            # Another emergency ended and released the elevators: this one still needs them
            released = [e for e in self.building.elevators if e.recall_floor is None]
            self.recall_all(released, time_s)
            self.work(time_s)
            if self.is_safe(time_s) and self.all_stand():
                self.state = "over"
                self.end_s = time_s
                for e in self.building.elevators:
                    e.release()

    def recall_all(self, elevators, time_s):
        """Stop the service of these elevators and bring them to a safe floor."""
        for e in elevators:
            for request in e.recall(self.safe_floor(e)):
                self.leave(request, time_s, request.src)

    def leave(self, request, time_s, floor, elevator_id=None):
        """This passenger leaves the building instead of going to the destination."""
        self.evacuated.append((request, time_s, floor, elevator_id))

    def all_stand(self):
        """Are all the elevators empty, with an open door?"""
        return all(e.is_recalled() for e in self.building.elevators)

    def safe_floor(self, elevator):
        """Where this elevator has to let everybody out."""
        raise NotImplementedError

    def is_safe(self, time_s):
        """May the elevators work again?"""
        raise NotImplementedError

    def work(self, time_s):
        """Other things that happen during the emergency."""


class TimedEmergency(Emergency):
    """An emergency with a fixed length. Every elevator stops at the closest floor.

    The alarm comes WARNING_S before the danger, so the elevators can react first.
    With falls=True our own building falls too, during the danger. This happens
    only after everybody had enough time to run down the stairs, and the elevators
    wait for the new building.
    """

    WARNING_S = 15  # from the alarm until the danger begins
    DANGER_S = 0
    CHECK_S = 0  # the time to check all the elevators
    CAN_FALL = True
    FALL_S = 20  # from the start of the danger until our building can fall
    LEAVE_S = 24  # to get out of the elevator and out of the building
    STAIRS_S = 0.9  # for every floor, if people run
    REBUILD_S = 50

    def __init__(self, building, start_s, falls=False):
        super().__init__(building, start_s)
        self.fall_s = None  # when our building falls
        if falls and self.CAN_FALL:
            empty_s = self.LEAVE_S + self.STAIRS_S * len(building.floors)
            self.fall_s = start_s + max(empty_s, self.WARNING_S + self.FALL_S)

    def safe_floor(self, elevator):
        return elevator.closest_stop()

    def is_safe(self, time_s):
        end_s = self.start_s + self.WARNING_S + self.DANGER_S
        if self.fall_s is not None:
            end_s = max(end_s, self.fall_s + self.REBUILD_S)
        return time_s >= end_s + self.CHECK_S


class Earthquake(TimedEmergency):
    kind = "earthquake"
    WARNING_S = 10  # sensors feel the first small waves
    DANGER_S = 50  # the ground shakes
    FALL_S = 14
    CHECK_S = 50


class Volcano(TimedEmergency):
    kind = "volcano"
    DANGER_S = 75  # lava and ash fall on the city
    FALL_S = 30
    CHECK_S = 15


class Meteors(TimedEmergency):
    kind = "meteors"
    DANGER_S = 48
    CHECK_S = 15
    FALL_S = 24


class Monster(TimedEmergency):
    kind = "monster"
    DANGER_S = 95
    FALL_S = 77
    CHECK_S = 15


class Tornado(TimedEmergency):
    kind = "tornado"
    CAN_FALL = False  # everybody stays in the lobby
    DANGER_S = 48
    CHECK_S = 15

    def safe_floor(self, elevator):
        return lobby_of(self.building, elevator)


class Tsunami(TimedEmergency):
    kind = "tsunami"
    CAN_FALL = False  # everybody stays upstairs
    DANGER_S = 85  # until the water is gone
    CHECK_S = 15
    SAFE_PART = 0.6  # how high the safe floor is, as a part of the building

    def safe_floor(self, elevator):
        high = self.SAFE_PART * self.building.floors[-1]
        return min(elevator.floors, key=lambda f: (f < high, abs(f - high)))


class Fire(Emergency):
    kind = "fire"
    TEAM_ARRIVES_S = 24  # from the alarm until the team is at the elevators
    ENTER_S = 4  # to get into the elevator
    PUT_OUT_S = 30
    RETURN_S = 12  # to walk back to the elevator
    LAST_CHECK_S = 8

    def __init__(self, building, start_s, floor=None):
        super().__init__(building, start_s)
        top = len(building.floors) - 1
        self.floor = building.floors[max(1, round(top * 0.6))] if floor is None else floor
        self.team_elevator = None
        self.enter_s = None  # the team gets into the elevator
        self.up_s = None  # the team is below the fire
        self.out_s = None  # the fire is out
        self.down_s = None  # the team is in the lobby again

    def safe_floor(self, elevator):
        return lobby_of(self.building, elevator)

    def is_safe(self, time_s):
        return self.down_s is not None and time_s >= self.down_s + self.LAST_CHECK_S

    def work(self, time_s):
        """Bring the firefighters up, and after their work down again."""
        team = self.team_elevator
        if team is None:
            if time_s >= self.start_s + self.TEAM_ARRIVES_S:
                self._choose_elevator(time_s)
        elif self.up_s is None:
            if team.recall_floor != self.floor - 1:
                if time_s >= self.enter_s + self.ENTER_S:
                    team.recall(self.floor - 1)
            elif team.is_recalled():
                self.up_s = time_s
        elif self.out_s is None:
            if time_s >= self.up_s + self.PUT_OUT_S:
                self.out_s = time_s
        elif self.down_s is None:
            if team.recall_floor != self.safe_floor(team):
                if time_s >= self.out_s + self.RETURN_S:
                    team.recall(self.safe_floor(team))
            elif team.is_recalled():
                self.down_s = time_s

    def _choose_elevator(self, time_s):
        ready = [
            e
            for e in self.building.elevators
            if e.is_recalled() and self.floor - 1 in e.floors
        ]
        if ready:  # not a broken one, if possible
            self.team_elevator = max(ready, key=lambda e: e.in_service)
            self.enter_s = time_s


def lobby_of(building, elevator):
    """The lobby, or the lowest floor of an elevator that does not stop there."""
    lobby = building.lobby_floor
    return lobby if lobby in elevator.floors else elevator.floors[0]


EMERGENCIES = {
    kind.kind: kind
    for kind in (Earthquake, Fire, Tornado, Tsunami, Volcano, Meteors, Monster)
}
