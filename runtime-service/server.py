import subprocess
import time
import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
lock = threading.Lock()
class Handler(BaseHTTPRequestHandler):
    def reply(self, data, code=200):
        body = json.dumps(data).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)
    def do_POST(self):
        if self.path != "/execution/test":
            return self.reply({"error": "Not found"}, 404)
        if not lock.acquire(blocking=False):
            return self.reply({"error": "Execution already running"}, 429)
        start = time.monotonic()
        try:
            result = subprocess.run(
                ["python", "-m", "pytest", "sample-app/", "-v",
                 "-p", "no:cacheprovider"],
                capture_output=True,
                text=True,
                timeout=60
            )
            self.reply({
                "status": "PASSED" if result.returncode == 0 else "FAILED",
                "exit_code": result.returncode,
                "duration_seconds": round(time.monotonic() - start, 2),
                "stdout": result.stdout,
                "stderr": result.stderr,
                "execution_mode": "controlled_sample_tests",
                "workflow_execution_verified": False
            })
        except subprocess.TimeoutExpired:
            self.reply({
                "status": "TIMEOUT",
                "exit_code": None,
                "duration_seconds": 60,
                "workflow_execution_verified": False
            })
        finally:
            lock.release()
ThreadingHTTPServer(("0.0.0.0", 8080), Handler).serve_forever()
