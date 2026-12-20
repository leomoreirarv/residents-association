import socket

from app.serve import bind, open_sockets


def test_bind_ipv4_returns_a_listening_address():
    sock = bind(socket.AF_INET, "127.0.0.1", 0)
    try:
        assert sock.getsockname()[1] != 0
    finally:
        sock.close()


def test_open_sockets_always_has_ipv4_first():
    sockets = open_sockets(0)
    try:
        assert sockets[0].family == socket.AF_INET
        assert len(sockets) in (1, 2)
    finally:
        for sock in sockets:
            sock.close()
