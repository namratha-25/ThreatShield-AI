from pathlib import Path
from urllib.parse import quote, urlsplit

import httpx

from backend.app.config import settings


BUCKET_NAME = "threatshield-evidence"
STORAGE_PREFIX = "supabase://"


def is_supabase_path(file_path: str | None) -> bool:
    return bool(file_path and file_path.startswith(STORAGE_PREFIX))


def _credentials():
    base_url = (settings.SUPABASE_URL or "").rstrip("/")
    service_key = settings.SUPABASE_SERVICE_ROLE_KEY

    if not base_url or not service_key:
        raise RuntimeError(
            "Supabase Storage is not configured. Check SUPABASE_URL "
            "and SUPABASE_SERVICE_ROLE_KEY."
        )

    return base_url, service_key


def is_configured() -> bool:
    """Supabase is used only when both the URL and the server-side key are set."""
    return bool(settings.SUPABASE_URL and settings.SUPABASE_SERVICE_ROLE_KEY)


def _headers(service_key: str) -> dict:
    return {
        "apikey": service_key,
        "Authorization": f"Bearer {service_key}",
    }


async def upload_bytes(
    file_bytes: bytes,
    object_path: str,
    content_type: str = "application/octet-stream",
    upsert: bool = False,
) -> str:
    """Upload to Supabase when configured, otherwise write under UPLOAD_DIR."""
    if not file_bytes:
        raise ValueError("Cannot upload an empty file.")

    clean_path = object_path.strip("/")
    if (
        not clean_path
        or "\\" in clean_path
        or ".." in clean_path.split("/")
    ):
        raise ValueError("Invalid storage object path.")

    if not is_configured():
        local_root = Path(settings.UPLOAD_DIR).resolve()
        destination = (local_root / clean_path).resolve()

        if not destination.is_relative_to(local_root):
            raise ValueError("Invalid local storage path.")

        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_bytes(file_bytes)
        return str(destination)

    base_url, service_key = _credentials()
    encoded_path = quote(clean_path, safe="/")
    url = f"{base_url}/storage/v1/object/{BUCKET_NAME}/{encoded_path}"

    headers = _headers(service_key)
    headers["Content-Type"] = content_type
    headers["x-upsert"] = "true" if upsert else "false"

    async with httpx.AsyncClient(timeout=90.0) as client:
        response = await client.post(url, content=file_bytes, headers=headers)

    if response.is_error:
        raise RuntimeError(
            f"Supabase Storage upload failed with HTTP {response.status_code}."
        )

    return f"{STORAGE_PREFIX}{BUCKET_NAME}/{clean_path}"


async def download_bytes(file_path: str) -> bytes:
    """Download from Supabase or read a legacy/local development file."""
    if not is_supabase_path(file_path):
        path = Path(file_path)
        if not path.is_file():
            raise FileNotFoundError("Evidence file was not found.")
        return path.read_bytes()

    parsed = urlsplit(file_path)
    bucket = parsed.netloc
    object_path = parsed.path.lstrip("/")

    if bucket != BUCKET_NAME or not object_path:
        raise ValueError("Invalid Supabase Storage reference.")

    base_url, service_key = _credentials()
    encoded_path = quote(object_path, safe="/")
    url = f"{base_url}/storage/v1/object/{bucket}/{encoded_path}"

    async with httpx.AsyncClient(timeout=90.0) as client:
        response = await client.get(url, headers=_headers(service_key))

    if response.is_error:
        raise RuntimeError(
            f"Supabase Storage download failed with HTTP {response.status_code}."
        )

    return response.content


async def save_evidence(file_bytes: bytes, local_path: str, object_path: str) -> str:
    """Store bytes and return the reference kept in the database.

    Local mode writes exactly to ``local_path`` (the previous behaviour);
    Supabase mode uploads to ``object_path`` and returns a ``supabase://`` ref.
    """
    if is_configured():
        return await upload_bytes(file_bytes, object_path, upsert=True)
    import os
    os.makedirs(os.path.dirname(local_path) or ".", exist_ok=True)
    with open(local_path, "wb") as handle:
        handle.write(file_bytes)
    return local_path


def download_bytes_sync(file_path: str) -> bytes:
    """Blocking download of a supabase:// reference (used by the integrity re-hash)."""
    parsed = urlsplit(file_path)
    object_path = parsed.path.lstrip("/")
    if not is_supabase_path(file_path) or parsed.netloc != BUCKET_NAME or not object_path:
        raise ValueError("Invalid Supabase Storage reference.")
    base_url, service_key = _credentials()
    url = f"{base_url}/storage/v1/object/{parsed.netloc}/{quote(object_path, safe='/')}"
    response = httpx.get(url, headers=_headers(service_key), timeout=90.0)
    if response.is_error:
        raise RuntimeError(f"Supabase Storage download failed with HTTP {response.status_code}.")
    return response.content


def upload_bytes_sync(file_bytes: bytes, object_path: str, content_type: str = "application/octet-stream") -> str:
    """Blocking upload for the demo seeder, which is not async. Returns the supabase:// reference."""
    clean_path = object_path.strip("/")
    if not file_bytes or not clean_path or "\\" in clean_path or ".." in clean_path.split("/"):
        raise ValueError("Invalid storage object.")
    base_url, service_key = _credentials()
    headers = {**_headers(service_key), "Content-Type": content_type, "x-upsert": "true"}
    url = f"{base_url}/storage/v1/object/{BUCKET_NAME}/{quote(clean_path, safe='/')}"
    response = httpx.post(url, content=file_bytes, headers=headers, timeout=90.0)
    if response.is_error:
        raise RuntimeError(f"Supabase Storage upload failed with HTTP {response.status_code}.")
    return f"{STORAGE_PREFIX}{BUCKET_NAME}/{clean_path}"
