"""Tests the messages to the ESP32. A small local server plays the ESP32."""

import json
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer

from elevator_system.esp32_allocator import Esp32Allocator, describe
from elevator_system.models import Request
from tests.helpers import make_building


class FakeEsp32(BaseHTTPRequestHandler):
    """Always chooses the last elevator."""

    def do_POST(self):
        size = int(self.headers["Content-Length"])
        message = json.loads(self.rfile.read(size))
        answer = json.dumps(
            {
                "request_id": message["request_id"],
                "elevator_id": message["elevators"][-1]["id"],
            }
        ).encode()
        self.send_response(200)
        self.send_header("Content-Length", str(len(answer)))
        self.end_headers()
        self.wfile.write(answer)

    def log_message(self, *args):
        pass


class TestEsp32Allocator(unittest.TestCase):
    def test_returns_the_answer_of_the_esp32(self):
        server = HTTPServer(("127.0.0.1", 0), FakeEsp32)
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        allocator = Esp32Allocator(f"127.0.0.1:{server.server_port}")
        elevators = make_building(start_floors=(0, 5, 9)).elevators
        self.assertEqual(allocator.choose(Request("P1", 0, 0, 5), elevators), "E3")

    def test_clear_error_when_there_is_no_esp32(self):
        server = HTTPServer(("127.0.0.1", 0), FakeEsp32)
        port = server.server_port
        server.server_close()  # now nobody listens there
        with self.assertRaises(ConnectionError):
            Esp32Allocator(f"127.0.0.1:{port}").connect()

    def test_describes_the_door_and_the_passengers(self):
        elevator = make_building().elevators[0]
        elevator.add_request(Request("P1", 0, 0, 5))
        while elevator.door_action != "board":
            elevator.step(0.1)
        data = describe(elevator)
        self.assertEqual(data["waiting"], [[0, 0, 5]])
        self.assertEqual(data["door_action"], 3)
        self.assertEqual(data["door_passenger"], 0)


if __name__ == "__main__":
    unittest.main()
