"""Optional Supabase storage: local by default, remote only when URL + service key are set."""
import hashlib

import pytest

from backend.app.config import settings
from backend.app.services import storage_service
from backend.app.services.evidence_integrity import check_stored_file


async def test_local_is_default(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "SUPABASE_URL", None)
    monkeypatch.setattr(settings, "SUPABASE_SERVICE_ROLE_KEY", None)
    target = tmp_path / "a" / "x.bin"
    ref = await storage_service.save_evidence(b"data", str(target), "cases/x.bin")
    assert ref == str(target) and target.read_bytes() == b"data"
    assert not storage_service.is_supabase_path(ref)
    assert await storage_service.download_bytes(ref) == b"data"


async def test_remote_when_configured(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setattr(settings, "SUPABASE_SERVICE_ROLE_KEY", "secret-key")
    store = {}

    class Resp:
        def __init__(self, content=b"", code=200):
            self.content, self.status_code, self.is_error = content, code, code >= 400

    class Client:
        def __init__(self, **kw): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        async def post(self, url, content, headers):
            store[url] = content
            return Resp()
        async def get(self, url, headers):
            return Resp(store[url])

    monkeypatch.setattr(storage_service.httpx, "AsyncClient", Client)
    monkeypatch.setattr(storage_service.httpx, "get", lambda url, headers, timeout: Resp(store[url]))
    local = tmp_path / "never.bin"
    ref = await storage_service.save_evidence(b"evidence", str(local), "cases/c1/e.bin")
    assert ref == "supabase://threatshield-evidence/cases/c1/e.bin" and not local.exists()
    assert "secret-key" not in ref
    assert await storage_service.download_bytes(ref) == b"evidence"
    assert check_stored_file(ref, hashlib.sha256(b"evidence").hexdigest())["status"] == "matched"
    assert check_stored_file(ref, "0" * 64)["status"] == "mismatch"


async def test_rejects_traversal_and_empty():
    with pytest.raises(ValueError):
        await storage_service.upload_bytes(b"x", "../evil")
    with pytest.raises(ValueError):
        await storage_service.upload_bytes(b"", "ok.bin")
    with pytest.raises(ValueError):
        await storage_service.download_bytes("supabase://other-bucket/x")
