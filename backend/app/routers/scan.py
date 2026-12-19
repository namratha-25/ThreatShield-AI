import hashlib
import time
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse
from fastapi.routing import APIRoute

from backend.app.core.rate_limit import auth_rate_limiter, extract_client_ip
from backend.app.i18n import get_language, localize
from backend.app.schemas.scan import ScanResponse
from backend.app.services import scam_digest, scanner, threat_intel

MAX_FILE = 10 * 1024 * 1024
MAX_BODY = MAX_FILE + 64 * 1024    # room for the form around the file
SCANS_PER_MINUTE = 30


def _too_large() -> HTTPException:
    return HTTPException(413, "The file is too large. The maximum is 10 MB.")


class LimitedBodyRoute(APIRoute):
    """Stops an oversized upload while it arrives, before the whole body has been received."""

    def get_route_handler(self):
        handler = super().get_route_handler()

        async def limited(request: Request):
            length = request.headers.get("content-length", "")
            if length.isdigit() and int(length) > MAX_BODY:
                raise _too_large()
            received = 0

            async def receive():
                nonlocal received
                message = await request.receive()
                received += len(message.get("body", b""))
                if received > MAX_BODY:
                    raise _too_large()
                return message

            return await handler(Request(request.scope, receive))

        return limited


router = APIRouter(tags=["Threat Scanner"], route_class=LimitedBodyRoute)


@router.get("/scan/demo-malware-sample", response_class=FileResponse)
async def demo_malware_sample():
    """The harmless demo text file whose hash is on the local known-bad list."""
    return FileResponse(threat_intel.FEEDS / "demo" / "simulated_malware_sample.txt", media_type="text/plain")


@router.post("/scan", response_model=ScanResponse)
async def scan(
    request: Request,
    background: BackgroundTasks,
    message: Optional[str] = Form(None, description="Text of an SMS, WhatsApp message or email"),
    url: Optional[str] = Form(None, description="A web link"),
    file: Optional[UploadFile] = File(None, description="Any file up to 10 MB. Only its SHA-256 is checked; it is not kept"),
    sample: bool = Form(False, description="True for the built-in demo samples, which are not counted in the weekly digest"),
    lang: str = Depends(get_language),
):
    """
    Scans one message, link or file. Send a form with exactly one of the three fields.
    The reasons come back in the language of the Accept-Language header (en, te or hi).
    For the weekly scam digest, a risky result is counted by scam type only. The content is not stored.
    """
    started = time.perf_counter()
    auth_rate_limiter.check_and_record(
        f"scan:ip:{extract_client_ip(request)}", max_attempts=SCANS_PER_MINUTE, window_seconds=60,
        detail="Too many scans. Please wait a minute and try again.")
    if sum(value is not None for value in (message, url, file)) != 1:
        raise HTTPException(422, "Send exactly one of: message, url or file.")

    if message is not None:
        if not message.strip():
            raise HTTPException(422, "Please enter a message.")
        if len(message) > scanner.MAX_MESSAGE:
            raise HTTPException(422, f"The message is too long (maximum {scanner.MAX_MESSAGE} characters).")
        result = await scanner.scan_message(message)
    elif url is not None:
        try:
            address = scanner.clean_url(url)
        except ValueError as exc:
            raise HTTPException(422, str(exc))
        result = await scanner.scan_url(address)
    else:
        digest, size = hashlib.sha256(), 0
        while chunk := await file.read(1024 * 1024):
            size += len(chunk)
            if size > MAX_FILE:
                raise _too_large()
            digest.update(chunk)
        if not size:
            raise HTTPException(422, "The file is empty.")
        result = await scanner.scan_hash(digest.hexdigest())
        result["file_name"] = (file.filename or "")[:255]

    if not sample:
        background.add_task(scam_digest.record_scan, result["type"], message or url or "", result["verdict"])
    result = localize(result, lang, ("detail", "message", "label", "source"))
    return {**result, "time_ms": round((time.perf_counter() - started) * 1000)}
