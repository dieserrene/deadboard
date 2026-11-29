import os
from contextlib import contextmanager
from pathlib import Path

import duckdb
from dotenv import load_dotenv

BASE_DIR = Path(__file__).parent
load_dotenv(BASE_DIR / ".env")

DB_PATH = BASE_DIR / os.getenv("DB_PATH", "data/history.duckdb")


class DatabaseManager:
    """Thread-safe access to the DuckDB history file."""

    def __init__(self, db_path: Path = DB_PATH):
        self.db_path = db_path

    def get_connection(self, read_only: bool = True) -> duckdb.DuckDBPyConnection:
        con = duckdb.connect(str(self.db_path), read_only=read_only)
        con.execute("SET memory_limit='2GB';")
        con.execute("SET threads=4;")
        return con

    @contextmanager
    def session(self, read_only: bool = True):
        con = self.get_connection(read_only=read_only)
        try:
            yield con
        finally:
            con.close()

    def exists(self) -> bool:
        return self.db_path.exists()


db_manager = DatabaseManager()
