import sqlite3
from collections.abc import Iterator
from contextlib import closing, contextmanager


@contextmanager
def connect(path: str) -> Iterator[sqlite3.Connection]:
    """A new connection each time: FastAPI runs requests in different threads.

    The inner "with" commits, or rolls back on an error. closing() closes.
    """
    with closing(sqlite3.connect(path)) as db, db:
        yield db
