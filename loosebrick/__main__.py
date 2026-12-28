"""the loosebrick command. it starts the server and opens the screens:  loosebrick  or  python -m loosebrick"""
import argparse
import json
import os
import socket
import sys
import threading
import urllib.request
import webbrowser

HOST = "127.0.0.1"  # only this computer can reach it


def port_number(text):
    if not text.isdigit() or not 1 <= int(text) <= 65535:
        raise argparse.ArgumentTypeError("a port is a number from 1 to 65535")
    return int(text)


def in_use(port):
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex((HOST, port)) == 0


def is_loosebrick(port):
    """asks the program on this port for its name"""
    direct = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        with direct.open(f"http://{HOST}:{port}/api/openapi.json", timeout=5) as answer:
            return json.loads(answer.read())["info"]["title"] == "loosebrick"
    except Exception:  # anything odd means it is some other program
        return False


def take(port):
    """holds the port, so nothing else can take it while the server starts"""
    s = socket.socket()
    # windows needs the first one to keep others out, the rest need the second to start again quickly
    s.setsockopt(socket.SOL_SOCKET, getattr(socket, "SO_EXCLUSIVEADDRUSE", socket.SO_REUSEADDR), 1)
    try:
        s.bind((HOST, port))
    except OSError:
        s.close()
        raise
    return s


def main(argv=None):
    parser = argparse.ArgumentParser(prog="loosebrick", description="See what your AI agent did, step by step.")
    parser.add_argument("--port", type=port_number, default=os.environ.get("LOOSEBRICK_PORT", "4100"), help="use another port (normally 4100)")
    parser.add_argument("--no-browser", action="store_true", help="don't open the browser")
    wanted = parser.parse_args(argv)
    port, url = wanted.port, f"http://{HOST}:{wanted.port}"

    def show():
        if not wanted.no_browser:
            webbrowser.open(url)

    taken = f"Port {port} is used by another program, so try another one: loosebrick --port {port + 1 if port < 65535 else 4100}"
    if in_use(port):
        if not is_loosebrick(port):
            sys.exit(taken)
        print(f"Loosebrick is already running. Open {url}")
        show()
        return
    try:
        held = take(port)
    except OSError:
        sys.exit(taken)

    # imported here, so a wrong option or a used port is answered at once
    import uvicorn

    from .server.app import make_app

    class Server(uvicorn.Server):
        async def startup(self, sockets=None):
            await super().startup(sockets)
            print(f"\n  Loosebrick is running. Open {url}\n  Press ctrl + c to stop it", flush=True)
            if port != 4100:
                print(f"  Your agent must know this port too. Set LOOSEBRICK_URL to {url}", flush=True)
            print(flush=True)
            threading.Thread(target=show, daemon=True).start()

    with held:
        try:
            Server(uvicorn.Config(make_app(), log_level="warning")).run(sockets=[held])
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
