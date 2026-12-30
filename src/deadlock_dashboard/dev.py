import signal
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FRONTEND = ROOT / "frontend"


def main() -> None:
    """Start the FastAPI backend and the Vite dev server together."""
    backend = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "main:app", "--reload", "--port", "8000"],
        cwd=ROOT,
    )
    frontend = subprocess.Popen(["npm", "run", "dev"], cwd=FRONTEND)

    def shutdown(*_):
        for proc in (backend, frontend):
            if proc.poll() is None:
                proc.terminate()
        for proc in (backend, frontend):
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
        sys.exit(0)

    signal.signal(signal.SIGINT, shutdown)
    signal.signal(signal.SIGTERM, shutdown)

    # Stop both as soon as one of them exits
    while backend.poll() is None and frontend.poll() is None:
        try:
            backend.wait(timeout=0.5)
        except subprocess.TimeoutExpired:
            pass
    shutdown()


if __name__ == "__main__":
    main()
