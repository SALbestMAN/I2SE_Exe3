# Allocation method

## Idea

For each elevator, estimate how much the total waiting time grows if it
takes the new request. Choose the elevator with the smallest increase.

    cost(elevator) = total time with the new request
                   - total time without it

The total time is the sum of the travel times left for all passengers
assigned to the elevator, until they reach their destinations. The cost
therefore includes both the new passenger's time and the delay caused
to the other passengers.

## How the time is estimated

We do a quick "dry run" of the elevator's route, using these rules:

1. The elevator continues in its current direction while it has stops there.
2. It then turns around and handles the other direction.
3. It picks up only passengers who travel in its current direction.
4. If it is full, the waiting passenger stays for a later pass.

The dry run counts travel time, door time and boarding time.

## Algorithm

    choose(request, elevators):
        best = none
        for each elevator that serves both src and dst:
            before = dry_run(elevator)
            after  = dry_run(elevator + request)
            cost   = after - before
            if best is none or cost < best cost:
                best = elevator
        return best.id

If two elevators have the same cost, the first one is chosen.

## Example

One floor takes 1 second and one stop takes 4 seconds.
A passenger wants to go from floor 5 to floor 8.

- A is at floor 4, going up to floor 9 with 3 passengers.
- B is empty at floor 9.

| Elevator | New passenger | Delay to others | Cost |
| -------- | ------------- | --------------- | ---- |
| A        | 8             | 3 x 8 = 24      | 32   |
| B        | 11            | 0               | 11   |

B is chosen, although A is closer.

## Baseline

`NearestAllocator` always chooses the elevator closest to the source
floor. We compare our method with it in the simulation.

## Limitations

The method is greedy: it does not know future requests and does not
change earlier decisions. It does not always give the best possible total.

## With the AI model

`--method ai` adds a price for keeping an elevator busy, because in rush hour
a busy elevator makes the next passengers wait:

    cost = growth of the total time + weight x growth of the busy time

The weight changes with the traffic. A trained model chooses it.
See [Sensors and AI](sensors-and-ai.md).
