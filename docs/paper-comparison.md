# Comparison with a research paper

## The paper

I-N. Tsai, Y-X. Wu, Y-H. Huang, Y-C. Chen, J-J. Ding,
_Optimization of Elevator Standby Scheduling Strategy in Smart Buildings_,
Applied System Innovation 8(5), 132, 2025.
<https://www.mdpi.com/2571-5577/8/5/132>

We chose it from the papers in the assignment because it is open access,
describes its method with formulas and reports numeric results.

## What the paper does

- **Baseline (closest car):** the closest idle elevator takes the request.
  If all are busy, the elevator with the shortest queue takes it.
- **Standby:** an elevator that is empty for 12 seconds moves to a floor
  where new passengers are expected. The system learns this from the
  recent calls: every floor gets a score, and new calls count more than
  old ones.

The choice of the elevator stays the same. Only the place where empty
elevators wait changes.

## What we do differently

|                            | Paper                       | Ours                                          |
| -------------------------- | --------------------------- | --------------------------------------------- |
| Choosing an elevator       | Closest car                 | The elevator whose total time grows the least |
| Where empty elevators wait | Each elevator decides alone | Elevators take the others into account        |
| Updating the plan          | Once for each empty period  | After every new call                          |

**The weakness we found:** in the paper's formula, each elevator chooses its
floor without looking at the others, so several empty elevators often wait
at the same floor. In our version, a floor matters less if another empty
elevator is already close to it, so they spread over the building.

## How we compared

- We wrote the paper's method in our simulator (`allocator.py`, `standby.py`).
- All the methods get exactly the same passengers.
- 4 traffic patterns with 10 request lists each, 100 passengers in a list.
  We used other lists (other seeds) while developing the method.
- We measure two times:
  - **Until pickup:** the waiting time that the paper reports
  - **Until arrival:** the time in our assignment

## Results

### Paper's building 1: 10 floors, 2 elevators

| Method                         | Until pickup (s) | Change   | Until arrival (s) | Change   | Floors travelled |
| ------------------------------ | ---------------- | -------- | ----------------- | -------- | ---------------- |
| Closest car (paper's baseline) | 21.5             | +0%      | 47.7              | +0%      | 743              |
| Closest car + standby (paper)  | 17.4             | -19%     | 43.6              | -9%      | 927              |
| Ours                           | 18.8             | -12%     | 45.4              | -5%      | 665              |
| Ours + paper's standby         | 15.1             | -30%     | 41.4              | -13%     | 883              |
| **Ours + our standby**         | **13.1**         | **-39%** | **39.4**          | **-17%** | 947              |

### Paper's building 2: 20 floors, 4 elevators

| Method                         | Until pickup (s) | Change   | Until arrival (s) | Change   | Floors travelled |
| ------------------------------ | ---------------- | -------- | ----------------- | -------- | ---------------- |
| Closest car (paper's baseline) | 28.6             | +0%      | 74.6              | +0%      | 1335             |
| Closest car + standby (paper)  | 24.6             | -14%     | 70.5              | -5%      | 1841             |
| Ours                           | 25.8             | -10%     | 72.5              | -3%      | 1141             |
| Ours + paper's standby         | 21.8             | -24%     | 68.1              | -9%      | 1672             |
| **Ours + our standby**         | **12.8**         | **-55%** | **59.0**          | **-21%** | 2045             |

### Our building (12 floors, 3 elevators), light traffic

| Method                         | Until pickup (s) | Change   | Until arrival (s) | Change   | Floors travelled |
| ------------------------------ | ---------------- | -------- | ----------------- | -------- | ---------------- |
| Closest car (paper's baseline) | 6.4              | +0%      | 16.0              | +0%      | 865              |
| Closest car + standby (paper)  | 5.6              | -13%     | 15.2              | -5%      | 1148             |
| Ours                           | 6.2              | -4%      | 15.7              | -2%      | 839              |
| Ours + paper's standby         | 5.4              | -16%     | 14.8              | -8%      | 1132             |
| **Ours + our standby**         | **4.4**          | **-31%** | **14.0**          | **-13%** | 1331             |

### Our building, heavy traffic

| Method                         | Until pickup (s) | Change   | Until arrival (s) | Change   | Floors travelled |
| ------------------------------ | ---------------- | -------- | ----------------- | -------- | ---------------- |
| Closest car (paper's baseline) | 12.5             | +0%      | 24.0              | +0%      | 742              |
| Closest car + standby (paper)  | 12.3             | -1%      | 23.9              | -1%      | 760              |
| Ours                           | 9.9              | -21%     | 20.9              | -13%     | 709              |
| Ours + paper's standby         | 9.8              | -22%     | 20.7              | -14%     | 746              |
| **Ours + our standby**         | **9.8**          | **-22%** | **20.8**          | **-14%** | 755              |

To repeat the comparison (a few minutes):

    python3 -m examples.compare_paper

## The numbers in the paper

| Building               | Closest car | Paper's method | Change |
| ---------------------- | ----------- | -------------- | ------ |
| 10 floors, 2 elevators | 0.350 min   | 0.270 min      | -22.9% |
| 20 floors, 4 elevators | 0.570 min   | 0.430 min      | -24.6% |

In our simulator the paper's method improved the same baseline by 19% and
14%. The direction is the same, but the size is not, because the two
simulations are not identical (see below).

## Conclusions

- With our standby, our method had the lowest time in the three cases with
  light traffic, for both ways of measuring.
- In heavy traffic, standby hardly matters, because the elevators are
  almost never empty. There the improvement comes from the choice of the
  elevator.
- **There is a price:** with our standby the elevators travel more floors
  than with the paper's method in three of the four cases, so they use more
  energy. The paper reports the same trade-off for its own standby.

## Limits of the comparison

- We compare with **our implementation** of the paper's method, not with
  the authors' program.
- The paper does not state door and boarding times. We used our own.
- The paper simulates whole weekdays with three traffic peaks. We used our
  four patterns, so our times must not be compared directly with the
  paper's times. Only the methods inside our tables can be compared.
- The paper can also change the size of its time window. The values for
  this are not given, so we used its fixed window of 240 minutes.
