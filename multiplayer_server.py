from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse
import json
import os
import threading
import time

PORT = int(os.environ.get("SALONE_MULTIPLAYER_PORT", "3001"))
players = {}
voice_signals = {}
lock = threading.Lock()


class Handler(BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def _json(self, status, value):
        data = json.dumps(value).encode("utf-8")
        self.send_response(status)
        self._cors()
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_POST(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/multiplayer/voice":
            try:
                length = int(self.headers.get("Content-Length", "0"))
                signal = json.loads(self.rfile.read(length) or b"{}")
                source = str(signal.get("from", "")).strip()
                target = str(signal.get("to", "")).strip()
                kind = str(signal.get("type", "")).strip()
                if not source or not target or kind not in ("offer", "answer", "candidate"):
                    return self._json(400, {"error": "invalid voice signal"})
                with lock:
                    voice_signals.setdefault(target, []).append(signal)
                return self._json(200, {"ok": True})
            except Exception as exc:
                return self._json(400, {"error": str(exc)})
        if parsed.path != "/api/multiplayer/state":
            return self._json(404, {"error": "not found"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            state = json.loads(self.rfile.read(length) or b"{}")
            player_id = str(state.get("id", "")).strip()
            if not player_id or len(player_id) > 80:
                return self._json(400, {"error": "invalid player id"})
            state["at"] = time.time()
            with lock:
                players[player_id] = state
            return self._json(200, {"ok": True})
        except Exception as exc:
            return self._json(400, {"error": str(exc)})

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/health":
            return self._json(200, {"ok": True, "players": len(players)})
        if parsed.path == "/api/multiplayer/voice/poll":
            player_id = parse_qs(parsed.query).get("player", [""])[0]
            with lock:
                result = voice_signals.pop(player_id, [])
            return self._json(200, result)
        if parsed.path != "/api/multiplayer/poll":
            return self._json(404, {"error": "not found"})
        player_id = parse_qs(parsed.query).get("player", [""])[0]
        now = time.time()
        with lock:
            expired = [key for key, state in players.items() if now - state.get("at", 0) > 12]
            for key in expired:
                players.pop(key, None)
            result = [state for key, state in players.items() if key != player_id]
        return self._json(200, result)

    def log_message(self, fmt, *args):
        return


if __name__ == "__main__":
    server = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    print(f"Sweet Salone multiplayer relay on http://0.0.0.0:{PORT}")
    server.serve_forever()
