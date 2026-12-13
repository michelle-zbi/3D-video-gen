#!/usr/bin/env python3
"""One browser sign-in for the YouTube tools: upload (yt_post.py) and read stats (YouTube Analytics).

    python3 reelkit/insights/yt_login.py

Opens the Google consent page, catches the reply on http://localhost:8091/oauth2callback (the redirect URI set on the
OAuth client, docs/youtube-setup.md), and writes .youtube/request.token in the format youtubeuploader reads.
The old token is replaced only after the new one arrives. Standard library only.
"""
import base64, hashlib, http.server, json, os, secrets, sys, urllib.parse, urllib.request, webbrowser
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
YTDIR = os.path.join(ROOT, '.youtube')
SECRETS = os.path.join(YTDIR, 'client_secrets.json')
TOKEN = os.path.join(YTDIR, 'request.token')
PORT = 8091
REDIRECT = f'http://localhost:{PORT}/oauth2callback'
SCOPES = ['https://www.googleapis.com/auth/youtube.upload',
          'https://www.googleapis.com/auth/youtube.readonly',
          'https://www.googleapis.com/auth/yt-analytics.readonly']


def main():
    if not os.path.isfile(SECRETS): sys.exit(f'missing {SECRETS}; see docs/youtube-setup.md')
    c = json.load(open(SECRETS)); c = c.get('web') or c.get('installed')
    state = secrets.token_urlsafe(16)
    verifier = secrets.token_urlsafe(64)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b'=').decode()
    url = c['auth_uri'] + '?' + urllib.parse.urlencode({
        'client_id': c['client_id'], 'redirect_uri': REDIRECT, 'response_type': 'code', 'scope': ' '.join(SCOPES),
        'access_type': 'offline', 'prompt': 'consent', 'state': state,
        'code_challenge': challenge, 'code_challenge_method': 'S256'})

    got = {}

    class H(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            if 'code' not in q and 'error' not in q:
                self.send_response(404); self.end_headers(); return
            got.update({k: v[0] for k, v in q.items()})
            self.send_response(200); self.send_header('Content-Type', 'text/plain; charset=utf-8'); self.end_headers()
            self.wfile.write('Signed in. You can close this tab and go back to the terminal.'.encode())

        def log_message(self, *a): pass

    srv = http.server.HTTPServer(('localhost', PORT), H)
    print('A browser window opens. Pick the account that owns the channel, choose the channel, allow access.')
    print('If you see "Google hasn\'t verified this app": Advanced, then Go to reel uploader.')
    print('If no window opens, paste this into the browser:\n' + url, flush=True)
    webbrowser.open(url)
    while not got: srv.handle_request()
    srv.server_close()

    if got.get('error'): sys.exit(f'sign-in refused: {got["error"]}')
    if got.get('state') != state: sys.exit('sign-in reply did not match this request (state mismatch); run again')
    body = urllib.parse.urlencode({'code': got['code'], 'client_id': c['client_id'],
                                   'client_secret': c['client_secret'], 'redirect_uri': REDIRECT,
                                   'grant_type': 'authorization_code', 'code_verifier': verifier}).encode()
    tok = json.loads(urllib.request.urlopen(urllib.request.Request(c['token_uri'], data=body)).read())
    if 'refresh_token' not in tok: sys.exit('Google sent no refresh token; run again')
    missing = [s for s in SCOPES if s not in tok.get('scope', '').split()]
    exp = datetime.now(timezone.utc) + timedelta(seconds=int(tok.get('expires_in', 3600)))
    out = {'access_token': tok['access_token'], 'token_type': tok.get('token_type', 'Bearer'),
           'refresh_token': tok['refresh_token'], 'expiry': exp.isoformat().replace('+00:00', 'Z'),
           'expires_in': int(tok.get('expires_in', 3600))}
    tmp = TOKEN + '.new'
    with open(os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), 'w') as f: json.dump(out, f)
    os.replace(tmp, TOKEN)
    print('Saved .youtube/request.token.' + (f' Not granted: {", ".join(missing)}' if missing else ' Upload and stats both allowed.'))


if __name__ == '__main__':
    main()
