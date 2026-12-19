"""The one way to check stored evidence: hash the file on disk again and compare it with the hash recorded at intake."""
import hashlib
import os
from typing import Any, Dict, Optional


def sha256_of_file(path: str) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def check_stored_file(path: Optional[str], recorded_hash: Optional[str]) -> Dict[str, Any]:
    """status is 'matched', 'mismatch', 'missing' or 'unreadable'. Only 'matched' is a pass."""
    recorded = (recorded_hash or "").strip().lower()
    if path and path.startswith("supabase://"):
        from backend.app.services import storage_service
        try:
            calculated = hashlib.sha256(storage_service.download_bytes_sync(path)).hexdigest()
        except Exception:
            return {"status": "unreadable", "passed": False, "calculated_hash": None, "detail": "File could not be read"}
        if calculated == recorded:
            return {"status": "matched", "passed": True, "calculated_hash": calculated,
                    "detail": "The SHA-256 of the stored file matches the hash recorded at intake"}
        return {"status": "mismatch", "passed": False, "calculated_hash": calculated,
                "detail": "The SHA-256 of the stored file does not match the hash recorded at intake"}
    if not path or not os.path.isfile(path):
        return {"status": "missing", "passed": False, "calculated_hash": None, "detail": "File missing"}
    try:
        calculated = sha256_of_file(path)
    except OSError:
        return {"status": "unreadable", "passed": False, "calculated_hash": None, "detail": "File could not be read"}
    if calculated == recorded:
        return {"status": "matched", "passed": True, "calculated_hash": calculated,
                "detail": "The SHA-256 of the stored file matches the hash recorded at intake"}
    return {"status": "mismatch", "passed": False, "calculated_hash": calculated,
            "detail": "The SHA-256 of the stored file does not match the hash recorded at intake"}
