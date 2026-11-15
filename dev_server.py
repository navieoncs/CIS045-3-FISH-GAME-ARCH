import http.server
import socketserver
import sys
import os
import json
import time
from urllib.parse import urlparse, parse_qs

# Persistent JSON Database file on disk (stores real players only)
DB_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'database.json')

def load_db():
    if not os.path.exists(DB_FILE):
        initial = {'players': {}}
        save_db(initial)
        return initial
    try:
        with open(DB_FILE, 'r', encoding='utf-8') as f:
            data = json.load(f)
            # Prune any legacy bot players if present
            players = data.get('players', {})
            bot_keys = ['tidal_wave', 'coral_queen', 'deep_strike', 'pearl_hunter', 'foam_fury']
            cleaned = False
            for k in bot_keys:
                if k in players:
                    del players[k]
                    cleaned = True
            for k, p in list(players.items()):
                if p.get('isBot'):
                    del players[k]
                    cleaned = True
            if cleaned:
                save_db(data)
            return data
    except Exception as e:
        print('[DB] Error loading DB file:', e)
        return {'players': {}}

def save_db(data):
    try:
        with open(DB_FILE, 'w', encoding='utf-8') as f:
            json.dump(data, f, indent=2)
    except Exception as e:
        print('[DB] Error saving DB file:', e)

# In-memory multiplayer room store: roomId -> { uid -> { data, lastSeen } }
ROOMS = {}

class GameRelayHTTPRequestHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache, no-store, must-revalidate')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(200)
        self.end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)

        # 1. Database: Leaderboard API
        if parsed.path == '/api/leaderboard':
            query = parse_qs(parsed.query)
            limit = int(query.get('limit', ['10'])[0])
            db = load_db()
            players_list = [p for p in db.get('players', {}).values() if not p.get('isBot')]
            # Sort by highScore descending
            players_list.sort(key=lambda p: int(p.get('highScore', 0)), reverse=True)
            top_players = players_list[:limit]

            body = json.dumps({
                'success': True,
                'leaderboard': top_players,
                'totalPlayers': len(players_list)
            }).encode('utf-8')

            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        # 1b. Fish API Relay
        if parsed.path == '/api/fish':
            try:
                import urllib.request
                req = urllib.request.Request(
                    'https://marcconrad.com/uob/fish/api.php',
                    headers={'User-Agent': 'AngryMermaids/1.0'}
                )
                with urllib.request.urlopen(req, timeout=4) as response:
                    body = response.read()
                    self.send_response(200)
                    self.send_header('Content-Type', 'application/json')
                    self.send_header('Content-Length', str(len(body)))
                    self.end_headers()
                    self.wfile.write(body)
                    return
            except Exception as e:
                # Fallback puzzle if external API is temporarily down
                fallback = {
                    'question': 'https://www.sanfoh.com/uob/fish/data/ch_784ebe_233066_006x006.png',
                    'fish': 6,
                    'chest': 6,
                    'isFallback': True
                }
                body = json.dumps(fallback).encode('utf-8')
                self.send_response(200)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Content-Length', str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return

        # 2. Database: Single Player Profile API
        if parsed.path.startswith('/api/players/'):
            clean_uid = parsed.path.split('/api/players/')[1].strip('/').replace('#', '_').replace('.', '_')
            db = load_db()
            players = db.setdefault('players', {})
            player = players.get(clean_uid)
            if not player:
                player = {
                    'uid': clean_uid,
                    'displayName': clean_uid,
                    'highScore': 0,
                    'gamesPlayed': 0,
                    'bestPower': 1,
                    'createdAt': time.strftime('%Y-%m-%dT%H:%M:%SZ')
                }
                players[clean_uid] = player
                save_db(db)

            body = json.dumps({'success': True, 'profile': player}).encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        # 3. Database: View Entire Database API
        if parsed.path in ('/api/db', '/api/database'):
            db = load_db()
            body = json.dumps(db, indent=2).encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        # 3. Database: All Players API
        if parsed.path == '/api/players':
            db = load_db()
            players_list = list(db.get('players', {}).values())
            body = json.dumps({'success': True, 'players': players_list}).encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        # 4. Multiplayer Room Sync API
        if parsed.path.startswith('/api/room/'):
            room_id = parsed.path.split('/api/room/')[1].strip('/')
            query = parse_qs(parsed.query)
            my_uid = query.get('uid', [''])[0]

            now = time.time()
            room = ROOMS.get(room_id, {})
            # Active players within last 12 seconds
            active_players = {
                uid: entry['data']
                for uid, entry in room.items()
                if now - entry.get('lastSeen', 0) < 12
            }

            other_players = {
                uid: data
                for uid, data in active_players.items()
                if uid != my_uid
            }

            body = json.dumps({
                'roomId': room_id,
                'players': other_players,
                'count': len(active_players),
                'totalInRoom': len(room)
            }).encode('utf-8')

            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        super().do_GET()

    def do_POST(self):
        parsed = urlparse(self.path)

        # 1. Database: Save / Update Player Score
        if parsed.path == '/api/players/save':
            content_length = int(self.headers.get('Content-Length', 0))
            raw_body = self.rfile.read(content_length)
            try:
                payload = json.loads(raw_body.decode('utf-8'))
                raw_uid = payload.get('uid', 'guest_player')
                clean_uid = str(raw_uid).replace('#', '_').replace('.', '_')
                display_name = payload.get('displayName') or clean_uid
                score = int(payload.get('score', 0))
                power = int(payload.get('power', 1))

                db = load_db()
                players = db.setdefault('players', {})
                existing = players.get(clean_uid, {
                    'uid': clean_uid,
                    'displayName': display_name,
                    'highScore': 0,
                    'gamesPlayed': 0,
                    'bestPower': 1,
                    'createdAt': time.strftime('%Y-%m-%dT%H:%M:%SZ')
                })

                existing['displayName'] = display_name
                existing['gamesPlayed'] = int(existing.get('gamesPlayed', 0)) + 1
                if score > int(existing.get('highScore', 0)):
                    existing['highScore'] = score
                if power > int(existing.get('bestPower', 1)):
                    existing['bestPower'] = power
                existing['lastPlayed'] = time.strftime('%Y-%m-%dT%H:%M:%SZ')

                players[clean_uid] = existing
                save_db(db)

                resp = json.dumps({'success': True, 'profile': existing}).encode('utf-8')
            except Exception as e:
                resp = json.dumps({'error': str(e)}).encode('utf-8')

            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(resp)))
            self.end_headers()
            self.wfile.write(resp)
            return

        # 2. Database: Init / Register Player
        if parsed.path == '/api/players/init':
            content_length = int(self.headers.get('Content-Length', 0))
            raw_body = self.rfile.read(content_length)
            try:
                payload = json.loads(raw_body.decode('utf-8'))
                raw_uid = payload.get('uid', 'guest_player')
                clean_uid = str(raw_uid).replace('#', '_').replace('.', '_')
                display_name = payload.get('displayName') or clean_uid
                email = payload.get('email', '')

                db = load_db()
                players = db.setdefault('players', {})
                if clean_uid not in players:
                    players[clean_uid] = {
                        'uid': clean_uid,
                        'displayName': display_name,
                        'email': email,
                        'highScore': 0,
                        'gamesPlayed': 0,
                        'bestPower': 1,
                        'createdAt': time.strftime('%Y-%m-%dT%H:%M:%SZ')
                    }
                    save_db(db)
                else:
                    if display_name:
                        players[clean_uid]['displayName'] = display_name
                    if email and not players[clean_uid].get('email'):
                        players[clean_uid]['email'] = email
                    save_db(db)

                resp = json.dumps({'success': True, 'profile': players[clean_uid]}).encode('utf-8')
            except Exception as e:
                resp = json.dumps({'error': str(e)}).encode('utf-8')

            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(resp)))
            self.end_headers()
            self.wfile.write(resp)
            return

        # 3. Multiplayer Room: Join / State
        if parsed.path in ('/api/room/join', '/api/room/state'):
            content_length = int(self.headers.get('Content-Length', 0))
            raw_body = self.rfile.read(content_length)
            try:
                payload = json.loads(raw_body.decode('utf-8'))
                room_id = payload.get('roomId')
                uid = payload.get('uid')
                data = payload.get('data') if 'data' in payload else payload

                if room_id and uid:
                    if room_id not in ROOMS:
                        ROOMS[room_id] = {}
                    ROOMS[room_id][uid] = {
                        'data': data,
                        'lastSeen': time.time()
                    }
                    resp = json.dumps({'success': True, 'count': len(ROOMS[room_id])}).encode('utf-8')
                else:
                    resp = json.dumps({'error': 'Missing roomId or uid'}).encode('utf-8')
            except Exception as e:
                resp = json.dumps({'error': str(e)}).encode('utf-8')

            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(resp)))
            self.end_headers()
            self.wfile.write(resp)
            return

        # 4. Multiplayer Room: Leave
        if parsed.path == '/api/room/leave':
            content_length = int(self.headers.get('Content-Length', 0))
            raw_body = self.rfile.read(content_length)
            try:
                payload = json.loads(raw_body.decode('utf-8'))
                room_id = payload.get('roomId')
                uid = payload.get('uid')
                if room_id in ROOMS and uid in ROOMS[room_id]:
                    del ROOMS[room_id][uid]
            except Exception:
                pass
            resp = b'{"success":true}'
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(resp)))
            self.end_headers()
            self.wfile.write(resp)
            return

        self.send_response(404)
        self.end_headers()

if __name__ == '__main__':
    port = 3000
    socketserver.TCPServer.allow_reuse_address = True
    try:
        with socketserver.TCPServer(('', port), GameRelayHTTPRequestHandler) as httpd:
            print(f'Serving Angry Mermaids on http://localhost:{port} with real-time room relay, fish proxy & persistent database...')
            sys.stdout.flush()
            httpd.serve_forever()
    except Exception as e:
        print('Server error:', e)
        sys.exit(1)
