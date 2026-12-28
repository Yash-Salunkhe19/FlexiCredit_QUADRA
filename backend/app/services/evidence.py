"""Checks a receipt image by reading it, not by trusting its name or declared type."""

import hashlib
import io
import threading
import warnings
from dataclasses import dataclass

from PIL import Image, UnidentifiedImageError

from app.core.errors import AppError, UnprocessableError
from app.models.repayments import MAX_EVIDENCE_BYTES

MAX_PIXELS = 30_000_000
# MPO is a JPEG with a second picture inside, which some phone cameras write.
MEDIA_TYPES = {"JPEG": "image/jpeg", "MPO": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}
_one_at_a_time = threading.Lock()  # a decoded photo needs up to 120 MB and the free host has 512 MB


class EvidenceTooLargeError(AppError):
    status_code, code = 413, "evidence_too_large"


class InvalidEvidenceError(UnprocessableError):
    code = "invalid_evidence"


@dataclass(frozen=True)
class Checked:
    content: bytes
    media_type: str
    sha256: str


def check_image(content: bytes) -> Checked:
    if len(content) > MAX_EVIDENCE_BYTES:
        raise EvidenceTooLargeError("The image is larger than 5 MB.")
    try:
        with _one_at_a_time, warnings.catch_warnings():
            warnings.simplefilter("ignore", Image.DecompressionBombWarning)  # the size is checked below, before decoding
            with Image.open(io.BytesIO(content), formats=("JPEG", "PNG", "WEBP")) as image:
                media_type = MEDIA_TYPES[image.format or ""]
                if image.width * image.height > MAX_PIXELS:
                    raise InvalidEvidenceError("The image has too many pixels. Use a screenshot or a smaller photo.")
                if media_type != "image/jpeg" and getattr(image, "is_animated", False):
                    raise InvalidEvidenceError("Moving images are not accepted.")
                image.load()  # finds damaged and cut-off files
    except (UnidentifiedImageError, Image.DecompressionBombError, KeyError, OSError, SyntaxError, ValueError) as exc:
        raise InvalidEvidenceError("The file is not a readable JPG, PNG or WEBP image.") from exc
    return Checked(content, media_type, hashlib.sha256(content).hexdigest())
