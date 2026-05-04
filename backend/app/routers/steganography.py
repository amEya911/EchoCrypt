"""Steganography API endpoints for encoding and decoding hidden messages in WAV files."""

import os

from fastapi import APIRouter, File, Form, UploadFile
from fastapi.responses import JSONResponse, Response
from starlette.exceptions import HTTPException

from app.exceptions import AudioValidationError, CapacityError, DecodeError, EncryptionError
from app.services import decoder, encoder
from app.services.wav_utils import convert_to_wav

router = APIRouter()

_MAX_FILE_SIZE = 200 * 1024 * 1024  # 200 MB


async def _read_upload(file: UploadFile) -> bytes:
    """Read and validate uploaded file size.

    Returns
    -------
    bytes
        File contents.

    Raises
    ------
    HTTPException
        400 if file is empty, 413 if file exceeds 200 MB.
    """
    data = await file.read()

    if not data:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    if len(data) > _MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail=f"File too large ({len(data) / (1024 * 1024):.1f} MB). Maximum size is 200 MB.",
        )

    return data


@router.post("/encode")
async def encode_audio(
    file: UploadFile = File(...),
    message: str = Form(...),
    password: str = Form(""),
    bits_per_sample: int = Form(1),
):
    """Encode a secret message into a WAV file using LSB steganography.

    Returns the modified WAV file as a downloadable attachment.
    """
    data = await _read_upload(file)

    # Convert to WAV if the file is not already PCM WAV (supports MP3, OGG, FLAC, etc.)
    try:
        original_name = file.filename or "audio.wav"
        data = convert_to_wav(data, original_name)
    except AudioValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    try:
        result = encoder.encode(
            wav_bytes=data,
            message=message,
            password=password if password else None,
            bits_per_sample=bits_per_sample,
        )
    except AudioValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except CapacityError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    # Build output filename from original
    original_name = file.filename or "audio.wav"
    stem, _ = os.path.splitext(original_name)
    output_name = f"{stem}_encoded.wav"

    return Response(
        content=result,
        media_type="audio/wav",
        headers={"Content-Disposition": f'attachment; filename="{output_name}"'},
    )


@router.post("/decode")
async def decode_audio(
    file: UploadFile = File(...),
    password: str = Form(""),
    bits_per_sample: int = Form(1),
):
    """Decode a hidden message from a WAV file.

    Returns the decoded message as JSON.
    """
    data = await _read_upload(file)

    try:
        message = decoder.decode(
            wav_bytes=data,
            password=password if password else None,
            bits_per_sample=bits_per_sample,
        )
    except AudioValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except EncryptionError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    except DecodeError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    return {"message": message}


@router.get("/health")
async def health_check():
    """Health check endpoint."""
    return {"status": "ok"}
