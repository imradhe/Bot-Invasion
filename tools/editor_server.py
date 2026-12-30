"""Serves the game locally and lets the editor pages save map.js.  Usage: python3 tools/editor_server.py"""
import functools, json, os, time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 8765
HOSTS = {f'127.0.0.1:{PORT}', f'localhost:{PORT}'}
HEADER = '// Campus map from OpenStreetMap, (c) OpenStreetMap contributors, ODbL. Via github.com/jupist/iiith3d. Edited with editor.html.\n'
KEYS = {'bounds', 'buildings', 'parts', 'roads', 'surf', 'park', 'kerbs', 'walls', 'pitches', 'water', 'trees', 'lamps', 'benches', 'cars', 'bikes', 'boundary', 'enclosures', 'places'}


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')  # so a saved map shows up on the next reload
        super().end_headers()

    def do_POST(self):
        # only this computer's own editor page may write: other sites cannot fake Host and Origin together
        host = self.headers.get('Host')
        if self.path != '/save' or host not in HOSTS or self.headers.get('Origin') != f'http://{host}' \
                or self.headers.get('Content-Type') != 'application/json':
            return self.send_error(403)
        try:
            data = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
            assert set(data) - {'bots'} == KEYS  # bots: the markers placed in bots.html
        except (ValueError, TypeError, AssertionError):
            return self.send_error(400, 'Not a map')
        target = os.path.join(ROOT, 'map.js')
        os.makedirs(os.path.join(ROOT, 'backups'), exist_ok=True)
        if os.path.exists(target):
            os.replace(target, os.path.join(ROOT, 'backups', time.strftime('map-%Y%m%d-%H%M%S.js')))
        with open(target, 'w') as f:
            f.write(HEADER + 'window.MAP=' + json.dumps(data, separators=(',', ':')) + ';\n')
        self.send_response(204)
        self.end_headers()


print(f'Game:  http://127.0.0.1:{PORT}/\nWalls: http://127.0.0.1:{PORT}/walls.html\nPlan:  http://127.0.0.1:{PORT}/plan.html\nEditor: http://127.0.0.1:{PORT}/editor.html\nBots: http://127.0.0.1:{PORT}/bots.html')
ThreadingHTTPServer(('127.0.0.1', PORT), functools.partial(Handler, directory=ROOT)).serve_forever()
