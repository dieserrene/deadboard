"""Team accounts stored in data/accounts.json.

The JSON file is the single source of truth for which accounts the grabber
loads. On first use it is seeded from the legacy ACCOUNT_IDS setting in .env.
"""

import json
import os
import re
import threading
from datetime import UTC, datetime
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).parent
load_dotenv(BASE_DIR / ".env")

ACCOUNTS_FILE = BASE_DIR / os.getenv("ACCOUNTS_FILE", "data/accounts.json")

STEAMID64_BASE = 76561197960265728
MAX_ACCOUNT_ID = 2**32 - 1

_lock = threading.Lock()


class AccountError(ValueError):
    """Raised when an account id cannot be parsed or is already present."""


def parse_account_id(raw: object) -> int:
    """Accept a 32-bit account id, SteamID64, SteamID3, SteamID2 or profile URL."""
    text = str(raw).strip()
    if not text:
        raise AccountError("Bitte eine Account-ID eingeben.")
    match = re.search(r"steamcommunity\.com/profiles/(\d+)", text)
    if match:
        text = match.group(1)
    match = re.fullmatch(r"\[?U:1:(\d+)\]?", text)
    if match:
        text = match.group(1)
    match = re.fullmatch(r"STEAM_[0-5]:([01]):(\d+)", text, re.IGNORECASE)
    if match:
        text = str(int(match.group(2)) * 2 + int(match.group(1)))
    if not re.fullmatch(r"\d+", text):
        raise AccountError("Ungültige ID: erwartet wird eine Zahl wie 235303166.")
    value = int(text)
    if value > MAX_ACCOUNT_ID:
        if value < STEAMID64_BASE:
            raise AccountError("Ungültige ID: erwartet wird eine 32-Bit-Account-ID.")
        value -= STEAMID64_BASE
    if not 1 <= value <= MAX_ACCOUNT_ID:
        raise AccountError("Ungültige Account-ID.")
    return value


def _seed_from_env() -> list[dict]:
    """Read the legacy ACCOUNT_IDS setting, keeping `# name` comments as names."""
    accounts: list[dict] = []
    for line in os.getenv("ACCOUNT_IDS", "").replace(",", "\n").splitlines():
        line = line.strip()
        if not line:
            continue
        id_part, _, comment = line.partition("#")
        try:
            account_id = parse_account_id(id_part)
        except AccountError:
            continue
        accounts.append(
            {
                "account_id": account_id,
                "name": comment.strip() or None,
                "added_at": None,
            }
        )
    return accounts


def _read(path: Path) -> list[dict]:
    with path.open(encoding="utf-8") as fh:
        data = json.load(fh)
    entries = data.get("accounts", []) if isinstance(data, dict) else data
    accounts: list[dict] = []
    for entry in entries:
        if isinstance(entry, dict):
            raw_id = entry.get("account_id")
            name = entry.get("name")
            added_at = entry.get("added_at")
        else:
            raw_id, name, added_at = entry, None, None
        try:
            account_id = parse_account_id(raw_id)
        except AccountError:
            continue
        accounts.append(
            {"account_id": account_id, "name": name, "added_at": added_at}
        )
    return accounts


def _write(path: Path, accounts: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f"{path.name}.tmp")
    payload = {"accounts": accounts}
    tmp.write_text(
        json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    os.replace(tmp, path)


def load_accounts(path: Path | None = None) -> list[dict]:
    """Accounts from the JSON file; seeds it from .env ACCOUNT_IDS on first use."""
    target = path or ACCOUNTS_FILE
    if target.exists():
        try:
            return _read(target)
        except (OSError, json.JSONDecodeError):
            return []
    accounts = _seed_from_env()
    if accounts:
        _write(target, accounts)
    return accounts


def account_ids(path: Path | None = None) -> list[int]:
    """Account ids in file order, for the grabber."""
    return [account["account_id"] for account in load_accounts(path)]


def add_account(
    raw_id: object, name: str | None = None, path: Path | None = None
) -> dict:
    """Append a new account to the JSON file and return it."""
    target = path or ACCOUNTS_FILE
    account_id = parse_account_id(raw_id)
    with _lock:
        accounts = load_accounts(target)
        if any(account["account_id"] == account_id for account in accounts):
            raise AccountError(f"Konto {account_id} ist bereits eingetragen.")
        account = {
            "account_id": account_id,
            "name": (name or "").strip() or None,
            "added_at": datetime.now(UTC).isoformat(timespec="seconds"),
        }
        accounts.append(account)
        _write(target, accounts)
    return account
