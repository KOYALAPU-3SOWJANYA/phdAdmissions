"""Secure document storage.

Files live on disk under STORAGE_DIR with random names. They are never exposed through a
public URL: every download goes through an authorised API endpoint.
"""

import hashlib
import logging
import socket
import struct
import uuid
from pathlib import Path

from fastapi import HTTPException, UploadFile

from app.core.config import settings

logger = logging.getLogger("phd.storage")

# magic bytes -> (content type, extension)
_SIGNATURES: list[tuple[bytes, str, str]] = [
    (b"%PDF-", "application/pdf", "pdf"),
    (b"\xff\xd8\xff", "image/jpeg", "jpg"),
    (b"\x89PNG\r\n\x1a\n", "image/png", "png"),
]


def detect_type(head: bytes) -> tuple[str, str] | None:
    for sig, ctype, ext in _SIGNATURES:
        if head.startswith(sig):
            return ctype, ext
    return None


def scan_for_malware(data: bytes) -> None:
    """Scan with ClamAV (clamd INSTREAM) when CLAMAV_HOST is configured."""
    if not settings.CLAMAV_HOST:
        return
    try:
        with socket.create_connection((settings.CLAMAV_HOST, settings.CLAMAV_PORT), timeout=20) as s:
            s.sendall(b"zINSTREAM\0")
            chunk = 1 << 16
            for i in range(0, len(data), chunk):
                part = data[i : i + chunk]
                s.sendall(struct.pack("!L", len(part)) + part)
            s.sendall(struct.pack("!L", 0))
            reply = s.recv(4096).decode(errors="ignore")
    except OSError:
        logger.exception("ClamAV scan failed")
        raise HTTPException(status_code=503, detail="Virus scanning is temporarily unavailable. Please retry.") from None
    if "FOUND" in reply:
        raise HTTPException(status_code=400, detail="The file failed the security scan and was rejected.")


async def save_upload(file: UploadFile, allow_pdf: bool = True) -> dict:
    max_bytes = settings.MAX_UPLOAD_MB * 1024 * 1024
    data = await file.read(max_bytes + 1)
    if len(data) == 0:
        raise HTTPException(status_code=400, detail="The uploaded file is empty.")
    if len(data) > max_bytes:
        raise HTTPException(status_code=413, detail=f"File is larger than {settings.MAX_UPLOAD_MB} MB.")
    detected = detect_type(data[:16])
    if detected is None:
        raise HTTPException(status_code=400, detail="Only PDF, JPG and PNG files are allowed.")
    ctype, ext = detected
    if not allow_pdf and ctype == "application/pdf":
        raise HTTPException(status_code=400, detail="This document must be a JPG or PNG image.")
    scan_for_malware(data)
    key = f"{uuid.uuid4().hex}.{ext}"
    sub = key[:2]
    target_dir = settings.storage_path / sub
    target_dir.mkdir(parents=True, exist_ok=True)
    (target_dir / key).write_bytes(data)
    original = Path(file.filename or f"document.{ext}").name[:200]
    return {
        "storage_key": f"{sub}/{key}",
        "content_type": ctype,
        "size_bytes": len(data),
        "sha256": hashlib.sha256(data).hexdigest(),
        "original_filename": original,
    }


def file_path(storage_key: str) -> Path:
    base = settings.storage_path
    path = (base / storage_key).resolve()
    if base not in path.parents:
        raise HTTPException(status_code=400, detail="Invalid file reference")
    if not path.exists():
        raise HTTPException(status_code=404, detail="File not found in storage")
    return path
