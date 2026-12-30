"""Compares the two allocation methods on one request."""

from elevator_system.allocator import LocalAllocator, NearestAllocator
from elevator_system.models import Building, Request

building = Building.from_file("config/building.json")
a = building.get_elevator("A")
b = building.get_elevator("B")

# A is at floor 4 with 3 passengers going to floor 9. B is empty at floor 9.
a.position = 4
a.passengers = [Request(f"P{i}", 0, 0, 9) for i in range(1, 4)]
b.position = 9

new_request = Request("P4", 0, 5, 8)  # from floor 5 to 8

ours = LocalAllocator()
for elevator in (a, b):
    print(
        f"{elevator.id}: distance {abs(elevator.position - new_request.src)}, "
        f"cost {ours.cost(new_request, elevator):.1f}"
    )

print("Nearest chooses:", NearestAllocator().choose(new_request, [a, b]))
print("Ours chooses:   ", ours.choose(new_request, [a, b]))
