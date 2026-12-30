"""Records the events of the simulation and writes them to a CSV file."""

import csv
import os


class OutputWriter:
    def __init__(self):
        self.rows = []

    def record(self, event, time_s, request, elevator_id, floor):
        """Save one event: ASSIGN, PICKUP or DROPOFF."""
        self.rows.append(
            [
                request.request_id,
                f"{time_s:.2f}",
                request.src,
                request.dst,
                elevator_id,
                event,
                floor,
            ]
        )

    def save(self, path):
        folder = os.path.dirname(path)
        if folder:
            os.makedirs(folder, exist_ok=True)
        with open(path, "w", newline="", encoding="utf-8") as file:
            writer = csv.writer(file)
            writer.writerow(
                ["request_id", "time_s", "src", "dst", "elevator_id", "event", "floor"]
            )
            writer.writerows(self.rows)
