"""Size and type checks for every uploaded file, and a limit for whole request bodies."""
import re
from typing import Optional

from fastapi import HTTPException, UploadFile
from fastapi.responses import JSONResponse

MB = 1024 * 1024
MAX_UPLOAD_MB = 25
MAX_JSON_BODY = 2 * MB
MAX_FORM_BODY = 60 * MB

IMAGES = frozenset("jpg jpeg png gif bmp webp tif tiff".split())
AUDIO = frozenset("wav mp3 m4a aac ogg opus flac webm amr".split())
DOCUMENTS = frozenset("pdf doc docx xls xlsx csv txt log json eml msg".split())
CITIZEN_EVIDENCE = IMAGES | AUDIO | DOCUMENTS | {"mp4", "zip"}
DISK_IMAGES = frozenset("zip dd img raw bin iso e01 001".split())


def too_large(max_mb: int = MAX_FORM_BODY // MB) -> HTTPException:
    return HTTPException(413, f"The file is too large (maximum {max_mb} MB).")


def safe_filename(name: Optional[str], default: str) -> str:
    """The name without folders ("../") and characters that a disk or a PDF cannot hold, at most 150 long."""
    last = re.split(r"[\\/]", name or "")[-1]
    return re.sub(r'[\x00-\x1f\x7f<>:"|?*\ud800-\udfff]', "_", last).strip(" .")[-150:] or default


async def read_upload(file: UploadFile, types: Optional[frozenset] = None, max_mb: int = MAX_UPLOAD_MB) -> bytes:
    """
    The bytes of an upload: 400 if the file is empty or its type is not accepted, 413 if it is too large.
    `types` is None where any file can be evidence (the forensic tools).
    """
    name = safe_filename(file.filename, "file")
    if types is not None:
        extension = name.rsplit(".", 1)[-1].lower() if "." in name else ""
        if extension not in types:
            raise HTTPException(400, f"Files of type '.{extension}' are not permitted here. Allowed: {', '.join(sorted(types))}.")
    contents = await file.read(max_mb * MB + 1)
    if not contents:
        raise HTTPException(400, f"The file '{name}' is empty.")
    if len(contents) > max_mb * MB:
        raise too_large(max_mb)
    return contents


class BodySizeLimit:
    """Stops an oversized request while it arrives, before it is held in memory or written to disk."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        headers = dict(scope["headers"])
        is_form = headers.get(b"content-type", b"").lower().startswith(b"multipart/")
        limit = MAX_FORM_BODY if is_form else MAX_JSON_BODY
        error = HTTPException(413, f"The request is too large (maximum {limit // MB} MB).")
        length = headers.get(b"content-length", b"")
        if length.isdigit() and int(length) > limit:
            return await JSONResponse({"detail": error.detail}, 413)(scope, receive, send)
        received = 0

        async def limited():
            nonlocal received
            message = await receive()
            received += len(message.get("body", b""))
            if received > limit:
                raise error
            return message

        await self.app(scope, limited, send)
