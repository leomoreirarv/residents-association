"""Start the API on IPv4 and on IPv6 at the same time.

Why: on Fly, other apps reach this API over the private network, which uses IPv6.
Fly's health check connects over IPv4. A plain "uvicorn --host ::" listens only on IPv6,
so the check fails. Uvicorn takes only one --host, so we open the two sockets here.

Run with:  python -m app.serve
"""

import logging
import os
import socket

import uvicorn

logger = logging.getLogger(__name__)


def bind(family: socket.AddressFamily, host: str, port: int) -> socket.socket:
    sock = socket.socket(family, socket.SOCK_STREAM)
    sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    if family == socket.AF_INET6:
        # IPv6 only on this socket. IPv4 has its own socket.
        sock.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 1)
    sock.bind((host, port))
    sock.set_inheritable(True)
    return sock


def open_sockets(port: int) -> list[socket.socket]:
    sockets = [bind(socket.AF_INET, "0.0.0.0", port)]
    try:
        sockets.append(bind(socket.AF_INET6, "::", port))
    except OSError:
        # Some containers (docker compose by default) have no IPv6. IPv4 is enough there.
        logger.warning("IPv6 is not available. Listening on IPv4 only.")
    return sockets


def main() -> None:
    port = int(os.environ.get("PORT", "8000"))
    config = uvicorn.Config("app.main:create", factory=True)
    uvicorn.Server(config).run(sockets=open_sockets(port))


if __name__ == "__main__":
    main()
