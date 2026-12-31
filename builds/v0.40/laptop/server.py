#!/usr/bin/env python3
import argparse
import hmac
import http.server
import json
import os
import queue
import re
import secrets
import shutil
import socket
import ssl
import subprocess
import sys
import tempfile
import threading
import time
import webbrowser
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

APP = "shift-buddy-laptop"
PROTO = 1
WEB = Path(__file__).resolve().parent.parent
PHONE_ORIGIN = "https://ironbytetools.github.io"
DAYS = 820
RENEW_DAYS = 30
MAX_BODY = 4 * 1024 * 1024
KEY_RE = re.compile(r"^sh-\d{1,16}$")
SRC_RE = re.compile(r"^[A-Za-z0-9]{1,40}$")
HOST_RE = re.compile(r"^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.local$")
TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".json": "application/json", ".txt": "text/plain; charset=utf-8"}


def app_version():
    m = re.search(r'APP_VERSION = "([^"]+)"', (WEB / "js" / "version.js").read_text())
    return m.group(1) if m else "?"


def data_home():
    if os.environ.get("SHIFT_BUDDY_HOME"):
        return Path(os.environ["SHIFT_BUDDY_HOME"])
    if sys.platform == "darwin":
        return Path.home() / "Library" / "Application Support" / "Shift Buddy"
    return Path.home() / ".shift-buddy"


def write_atomic(path, data, mode=0o600):
    fd, tmp = tempfile.mkstemp(dir=str(path.parent), prefix=".tmp-")
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
        os.chmod(tmp, mode)
        os.replace(tmp, str(path))
    except BaseException:
        if os.path.exists(tmp):
            os.unlink(tmp)
        raise


def local_host():
    if os.environ.get("SHIFT_BUDDY_HOST"):
        name = os.environ["SHIFT_BUDDY_HOST"]
    elif sys.platform == "darwin":
        name = subprocess.run(["scutil", "--get", "LocalHostName"], capture_output=True, text=True).stdout.strip()
    else:
        name = socket.gethostname().split(".")[0]
    name = name.lower()
    if not name.endswith(".local"):
        name += ".local"
    if not HOST_RE.match(name):
        raise RuntimeError("This computer's network name cannot be used: " + name)
    return name


class Certs:
    def __init__(self, home):
        self.dir = home / "tls"
        self.ca, self.crt, self.key, self.info = (self.dir / n for n in ("ca.crt", "server.crt", "server.key", "info.json"))

    def read(self):
        try:
            info = json.loads(self.info.read_text())
        except (OSError, ValueError):
            return None
        return info if all(p.exists() for p in (self.ca, self.crt, self.key)) else None

    def ssl_bin(self):
        for c in ("/usr/bin/openssl", shutil.which("openssl")):
            if c and os.path.exists(c):
                return c
        raise RuntimeError("openssl was not found on this computer.")

    def make(self, host):
        self.dir.mkdir(parents=True, exist_ok=True)
        os.chmod(self.dir, 0o700)
        ssl_bin = os.environ.get("SHIFT_BUDDY_OPENSSL") or self.ssl_bin()
        work = Path(tempfile.mkdtemp(prefix=".new-", dir=str(self.dir)))
        old_mask = os.umask(0o077)
        try:
            def run(*args):
                r = subprocess.run([ssl_bin, *args], cwd=str(work), capture_output=True, text=True)
                if r.returncode:
                    raise RuntimeError("openssl " + args[0] + " failed: " + r.stderr.strip()[-400:])
            stamp = datetime.now().strftime("%Y-%m-%d")
            (work / "ca.cnf").write_text("[req]\ndistinguished_name=dn\nx509_extensions=ext\nprompt=no\n[dn]\nCN=Shift Buddy laptop " + host[:-6][:24] + " " + stamp + "\n[ext]\nbasicConstraints=critical,CA:TRUE,pathlen:0\nkeyUsage=critical,keyCertSign,cRLSign\nsubjectKeyIdentifier=hash\nnameConstraints=critical,permitted;DNS:" + host + "\n")
            (work / "leaf.cnf").write_text("[req]\ndistinguished_name=dn\nprompt=no\n[dn]\nCN=Shift Buddy sync server\n[ext]\nbasicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\nsubjectKeyIdentifier=hash\nauthorityKeyIdentifier=keyid\nsubjectAltName=DNS:" + host + "\n")
            run("genrsa", "-out", "ca.key", "2048")
            run("genrsa", "-out", "server.key", "2048")
            run("req", "-new", "-x509", "-sha256", "-days", str(DAYS), "-key", "ca.key", "-config", "ca.cnf", "-set_serial", "0x" + secrets.token_hex(15), "-out", "ca.crt")
            run("req", "-new", "-sha256", "-key", "server.key", "-config", "leaf.cnf", "-out", "server.csr")
            run("x509", "-req", "-sha256", "-days", str(DAYS), "-in", "server.csr", "-CA", "ca.crt", "-CAkey", "ca.key", "-set_serial", "0x" + secrets.token_hex(15), "-extfile", "leaf.cnf", "-extensions", "ext", "-out", "server.crt")
            (work / "ca.key").unlink()
            info = {"v": 1, "host": host, "made": int(time.time()), "expires": int(time.time()) + DAYS * 86400}
            (work / "info.json").write_text(json.dumps(info))
            if self.read():
                keep = self.dir / ("old-" + datetime.now().strftime("%Y%m%d-%H%M%S"))
                keep.mkdir()
                for p in (self.ca, self.crt, self.info):
                    shutil.copy2(str(p), str(keep / p.name))
            for name in ("server.key", "server.crt", "ca.crt", "info.json"):
                os.replace(str(work / name), str(self.dir / name))
            return info
        finally:
            os.umask(old_mask)
            shutil.rmtree(str(work), ignore_errors=True)

    def context(self):
        c = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        c.minimum_version = ssl.TLSVersion.TLSv1_2
        c.load_cert_chain(str(self.crt), str(self.key))
        return c


def newer(a, b):
    if not b:
        return True
    if a.get("seq") != b.get("seq"):
        return a.get("seq", 0) > b.get("seq", 0)
    return a.get("at", 0) > b.get("at", 0)


def number(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


class Store:
    def __init__(self, home):
        self.dir = home / "shifts"
        self.dir.mkdir(parents=True, exist_ok=True)
        self.lock = threading.Lock()
        self.recs = {}
        self.bad = []
        for p in sorted(self.dir.glob("sh-*.json")):
            try:
                snap = json.loads(p.read_text())
                self.recs[self.ident(snap)] = snap
            except (OSError, ValueError, KeyError, TypeError):
                self.bad.append(p.name)

    @staticmethod
    def ident(snap):
        key, src = snap["shift"]["key"], snap["src"]
        if not (isinstance(key, str) and isinstance(src, str) and KEY_RE.match(key) and SRC_RE.match(src)):
            raise ValueError("bad shift key or phone id")
        return key + "_" + src

    @classmethod
    def valid(cls, snap):
        if not isinstance(snap, dict) or snap.get("format") != "shift-buddy-snapshot" or not isinstance(snap.get("shift"), dict):
            raise ValueError("not a snapshot")
        if not number(snap.get("v")) or int(snap["v"]) != 1:
            raise ValueError("snapshot version not supported")
        if not number(snap.get("seq")) or not number(snap.get("at")) or not isinstance(snap["shift"].get("trailers"), list) or not number(snap["shift"].get("pallets")):
            raise ValueError("snapshot is missing data")
        try:
            return cls.ident(snap)
        except KeyError:
            raise ValueError("snapshot is missing data")

    def put(self, snaps):
        ids = [(self.valid(s), s) for s in snaps]
        with self.lock:
            for ident, snap in ids:
                if not newer(snap, self.recs.get(ident)):
                    continue
                path = self.dir / (ident + ".json")
                if path.name in self.bad:
                    os.replace(str(path), str(path) + ".unreadable-" + str(int(time.time())))
                    self.bad.remove(path.name)
                write_atomic(path, json.dumps(snap, separators=(",", ":")).encode())
                self.recs[ident] = snap

    def has(self, key, src):
        with self.lock:
            return key + "_" + src in self.recs

    def all(self):
        with self.lock:
            return list(self.recs.values())


class Hub:
    def __init__(self):
        self.lock = threading.Lock()
        self.subs = []
        self.last = None

    def join(self):
        q = queue.Queue(maxsize=200)
        with self.lock:
            self.subs.append(q)
        return q

    def leave(self, q):
        with self.lock:
            if q in self.subs:
                self.subs.remove(q)

    def send(self, msg):
        with self.lock:
            self.last = {k: v for k, v in msg.items() if k != "snaps"}
            for q in list(self.subs):
                try:
                    q.put_nowait(msg)
                except queue.Full:
                    self.subs.remove(q)
                    q.closed = True


class State:
    def __init__(self, home, local_port, phone_port, origins):
        self.home = home
        home.mkdir(parents=True, exist_ok=True)
        os.chmod(str(home), 0o700)
        self.version = app_version()
        self.local_port, self.phone_port, self.origins = local_port, phone_port, origins
        self.store, self.hub, self.certs = Store(home), Hub(), Certs(home)
        self.cert = self.certs.read() or self.certs.make(local_host())
        self.phone_error = ""
        self.token = self.load_token()

    def load_token(self):
        p = self.home / "token"
        try:
            t = p.read_text().strip()
            if re.match(r"^[A-Za-z0-9_-]{32}$", t):
                return t
        except OSError:
            pass
        t = secrets.token_urlsafe(24)
        write_atomic(p, t.encode())
        return t

    def status(self):
        try:
            now_host = local_host()
        except RuntimeError:
            now_host = ""
        left = int((self.cert["expires"] - time.time()) // 86400)
        return {"app": APP, "v": PROTO, "version": self.version, "host": self.cert["host"], "hostNow": now_host, "port": self.phone_port, "certDays": left, "renew": left < RENEW_DAYS, "phoneError": self.phone_error, "bad": self.store.bad, "last": self.hub.last}


class Base(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "ShiftBuddy"
    sys_version = ""
    timeout = 75

    def log_message(self, *a):
        pass

    def reply(self, code, body=b"", ctype="application/json", extra=()):
        if isinstance(body, (dict, list)):
            body = json.dumps(body, separators=(",", ":")).encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        for k, v in extra:
            self.send_header(k, v)
        if self.close_connection:
            self.send_header("Connection", "close")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def refuse(self, code, msg, extra=()):
        self.close_connection = True
        self.reply(code, {"ok": False, "error": msg}, extra=extra)


class Phone(Base):
    def cors(self):
        o = self.headers.get("Origin", "")
        h = [("Vary", "Origin"), ("Cache-Control", "no-store")]
        if o in self.server.state.origins:
            h.append(("Access-Control-Allow-Origin", o))
        return h

    def do_OPTIONS(self):
        self.reply(204, extra=self.cors() + [("Access-Control-Allow-Methods", "POST"), ("Access-Control-Allow-Headers", "content-type"), ("Access-Control-Allow-Private-Network", "true"), ("Access-Control-Max-Age", "600")])

    def do_GET(self):
        self.refuse(404, "Nothing here", self.cors())

    def do_POST(self):
        st, cors = self.server.state, self.cors()
        if self.headers.get("Origin", "") not in st.origins:
            return self.refuse(403, "Origin not allowed", cors)
        if self.path != "/sync":
            return self.refuse(404, "Nothing here", cors)
        try:
            n = int(self.headers.get("Content-Length", ""))
        except ValueError:
            return self.refuse(411, "Length needed", cors)
        if n < 0 or n > MAX_BODY:
            return self.refuse(413, "Too large", cors)
        raw = self.rfile.read(n)
        try:
            m = json.loads(raw)
            if not isinstance(m, dict):
                raise ValueError("not an object")
        except (ValueError, RecursionError):
            return self.refuse(400, "Not JSON", cors)
        if not hmac.compare_digest(str(m.get("token", "")).encode(), st.token.encode()):
            return self.refuse(401, "Scan the laptop code again", cors)
        if m.get("v") != PROTO:
            return self.refuse(426, "Update Shift Buddy on the laptop", cors)
        src, cur, snaps = m.get("src"), m.get("cur") or "", m.get("snaps") or []
        if not (isinstance(src, str) and SRC_RE.match(src) and isinstance(cur, str) and (not cur or KEY_RE.match(cur)) and isinstance(snaps, list)):
            return self.refuse(400, "Bad message", cors)
        try:
            if any(not isinstance(s, dict) or s.get("src") != src for s in snaps):
                raise ValueError("snapshot from another phone")
            st.store.put(snaps)
        except ValueError as e:
            return self.refuse(400, str(e), cors)
        except OSError as e:
            return self.refuse(507, "The laptop could not save: " + str(e.strerror), cors)
        st.hub.send({"src": src, "cur": cur, "at": int(time.time() * 1000), "app": str(m.get("app", ""))[:12], "snaps": snaps})
        self.reply(200, {"ok": True, "v": PROTO, "app": st.version, "need": bool(cur) and not st.store.has(cur, src)}, extra=cors)


class Local(Base):
    def allowed(self):
        port = str(self.server.server_address[1])
        if self.headers.get("Host", "") not in ("localhost:" + port, "127.0.0.1:" + port):
            self.refuse(403, "Open this page as localhost")
            return False
        return True

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        if not self.allowed():
            return
        st, path = self.server.state, urlsplit(self.path).path
        nostore = [("Cache-Control", "no-store")]
        if path == "/api/status":
            return self.reply(200, st.status(), extra=nostore)
        if path == "/api/pair":
            return self.reply(200, {"code": "SBL1~" + st.cert["host"] + "~" + str(st.phone_port) + "~" + st.token}, extra=nostore)
        if path == "/api/shifts":
            return self.reply(200, st.store.all(), extra=nostore)
        if path == "/api/ca":
            return self.reply(200, st.certs.ca.read_bytes(), "application/x-x509-ca-cert", nostore + [("Content-Disposition", 'attachment; filename="shift-buddy-laptop.crt"')])
        if path == "/api/events":
            return self.events()
        if path == "/":
            return self.reply(302, extra=[("Location", "/dash.html")])
        self.static(path)

    def events(self):
        self.close_connection = True
        q = self.server.state.hub.join()
        try:
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Connection", "close")
            self.end_headers()
            self.wfile.write(b"retry: 2000\n: ready\n\n")
            while not getattr(q, "closed", False):
                try:
                    data = b"data: " + json.dumps(q.get(timeout=10), separators=(",", ":")).encode() + b"\n\n"
                except queue.Empty:
                    data = b": still here\n\n"
                self.wfile.write(data)
        except OSError:
            pass
        finally:
            self.server.state.hub.leave(q)

    def static(self, path):
        parts = [p for p in path.split("/") if p]
        f = WEB.joinpath(*parts).resolve() if not any(p.startswith(".") or "\\" in p or "\0" in p or "%" in p for p in parts) else None
        if not f or WEB not in f.parents or parts[0] == "laptop" or f.suffix not in TYPES or not f.is_file():
            return self.refuse(404, "Not found")
        self.reply(200, f.read_bytes(), TYPES[f.suffix], [("Cache-Control", "no-cache")])


class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 32

    def __init__(self, addr, handler, state, context=None):
        self.state, self.context = state, context
        super().__init__(addr, handler)

    def server_bind(self):
        self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        self.socket.bind(self.server_address)
        self.server_address = self.socket.getsockname()
        self.server_name, self.server_port = "localhost", self.server_address[1]

    def finish_request(self, request, client_address):
        if not self.context:
            return super().finish_request(request, client_address)
        request.settimeout(10)
        try:
            tls = self.context.wrap_socket(request, server_side=True)
        except (OSError, ValueError):
            return
        try:
            super().finish_request(tls, client_address)
        finally:
            try:
                tls.close()
            except OSError:
                pass

    def handle_error(self, request, client_address):
        if not isinstance(sys.exc_info()[1], (OSError, ValueError)):
            super().handle_error(request, client_address)


def running(port):
    import http.client
    c = http.client.HTTPConnection("127.0.0.1", port, timeout=2)
    try:
        c.request("GET", "/api/status", headers={"Host": "localhost:" + str(port)})
        s = json.loads(c.getresponse().read())
        return s.get("version") if s.get("app") == APP else None
    except (OSError, ValueError, AttributeError, http.client.HTTPException):
        return None
    finally:
        c.close()


def main():
    ap = argparse.ArgumentParser(description="Shift Buddy laptop server")
    ap.add_argument("--open", action="store_true")
    ap.add_argument("--new-certificate", action="store_true")
    ap.add_argument("--port", type=int, default=8788)
    ap.add_argument("--phone-port", type=int, default=8789)
    a = ap.parse_args()
    home = data_home()
    url = "http://localhost:" + str(a.port) + "/dash.html"
    try:
        local = Server(("127.0.0.1", a.port), Local, None)
    except OSError:
        v = running(a.port)
        if v == app_version() and not a.new_certificate:
            print("Shift Buddy is already running. Opening the dashboard.")
            if a.open:
                webbrowser.open(url)
            return 0
        print("Shift Buddy v" + v + " is running in another Terminal window. Close that window, then start this again." if v else "Port " + str(a.port) + " is in use by another program. Close it, then start this again.")
        return 1
    try:
        if a.new_certificate:
            home.mkdir(parents=True, exist_ok=True)
            Certs(home).make(local_host())
            print("New certificate made. Install it on the iPhone again: Automatic sync on the dashboard shows the steps.")
        origins = tuple(o for o in os.environ.get("SHIFT_BUDDY_ORIGINS", PHONE_ORIGIN).split(",") if o)
        st = State(home, a.port, a.phone_port, origins)
    except (RuntimeError, OSError) as e:
        print("Could not start: " + str(e))
        return 1
    local.state = st
    try:
        phone = Server(("0.0.0.0", a.phone_port), Phone, st, st.certs.context())
        threading.Thread(target=phone.serve_forever, daemon=True).start()
    except OSError as e:
        st.phone_error = "Phone port " + str(a.phone_port) + " could not open: " + str(e.strerror)
        print(st.phone_error)
    print("Shift Buddy v" + st.version + " laptop server")
    print("Dashboard:   " + url)
    print("Automatic sync:  https://" + st.cert["host"] + ":" + str(a.phone_port))
    print("Saved in:    " + str(home))
    print("Keep this window open during the shift. Close it to stop.", flush=True)
    if a.open:
        threading.Timer(0.5, webbrowser.open, (url,)).start()
    try:
        local.serve_forever()
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
