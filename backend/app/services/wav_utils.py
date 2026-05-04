"""WAV file I/O utilities.

Handles reading and writing PCM WAV files with support for
8-bit, 16-bit, 24-bit, and 32-bit sample widths.
"""

import io
import wave

import numpy as np

from app.exceptions import AudioValidationError


def validate_and_read(data: bytes) -> tuple[np.ndarray, dict]:
    """Validate a WAV file and return samples as a flat int64 numpy array.

    Parameters
    ----------
    data : bytes
        Raw WAV file bytes.

    Returns
    -------
    tuple[np.ndarray, dict]
        (samples, metadata) where samples is a flat int64 array of all
        interleaved samples and metadata contains n_channels, framerate,
        sampwidth, and n_frames.

    Raises
    ------
    AudioValidationError
        If the file is not a valid PCM WAV or uses an unsupported format.
    """
    try:
        buf = io.BytesIO(data)
        wf = wave.open(buf, "rb")
    except wave.Error as exc:
        raise AudioValidationError(f"Invalid WAV file: {exc}") from exc
    except EOFError as exc:
        raise AudioValidationError("Invalid WAV file: file is truncated or empty.") from exc
    except Exception as exc:
        raise AudioValidationError(f"Cannot read file as WAV: {exc}") from exc

    comptype = wf.getcomptype()
    if comptype != "NONE":
        wf.close()
        raise AudioValidationError(
            "Compressed audio not supported. Please provide an uncompressed PCM WAV file."
        )

    sampwidth = wf.getsampwidth()
    if sampwidth not in (1, 2, 3, 4):
        wf.close()
        raise AudioValidationError(
            f"Unsupported sample width: {sampwidth} bytes. Supported widths: 1, 2, 3, 4."
        )

    n_frames = wf.getnframes()
    if n_frames <= 0:
        wf.close()
        raise AudioValidationError("WAV file contains zero audio frames.")

    n_channels = wf.getnchannels()
    framerate = wf.getframerate()

    raw_bytes = wf.readframes(n_frames)
    wf.close()

    # Convert raw bytes to numpy int64 array
    if sampwidth == 1:
        # 8-bit WAV is unsigned (0–255), center at 128
        samples = np.frombuffer(raw_bytes, dtype=np.uint8).astype(np.int64)
    elif sampwidth == 2:
        samples = np.frombuffer(raw_bytes, dtype=np.int16).astype(np.int64)
    elif sampwidth == 3:
        # 24-bit: no native numpy dtype — manual handling
        raw = np.frombuffer(raw_bytes, dtype=np.uint8)
        # Reshape to (-1, 3) — each row is one 3-byte sample (little-endian)
        raw = raw.reshape(-1, 3)
        # Pad to 4 bytes: append a zero byte column on the high end
        padded = np.zeros((raw.shape[0], 4), dtype=np.uint8)
        padded[:, 0:3] = raw
        # View as int32 (little-endian)
        samples_i32 = padded.view(np.int32).flatten()
        # Arithmetic right-shift by 8 to sign-extend from 24-bit to 32-bit
        samples = (samples_i32 >> 8).astype(np.int64)
    elif sampwidth == 4:
        samples = np.frombuffer(raw_bytes, dtype=np.int32).astype(np.int64)

    meta = {
        "n_channels": n_channels,
        "framerate": framerate,
        "sampwidth": sampwidth,
        "n_frames": n_frames,
    }

    return samples, meta


def write_wav(samples: np.ndarray, meta: dict) -> bytes:
    """Convert an int64 sample array back to WAV file bytes.

    Parameters
    ----------
    samples : np.ndarray
        Flat int64 array of interleaved samples.
    meta : dict
        Metadata dict from validate_and_read (n_channels, framerate, sampwidth, n_frames).

    Returns
    -------
    bytes
        Complete WAV file as bytes.
    """
    sampwidth = meta["sampwidth"]

    if sampwidth == 1:
        raw_samples = samples.astype(np.uint8)
        raw_bytes = raw_samples.tobytes()
    elif sampwidth == 2:
        raw_samples = samples.astype(np.int16)
        raw_bytes = raw_samples.tobytes()
    elif sampwidth == 3:
        # Convert int64 back to 24-bit little-endian bytes
        # First shift left by 8 to undo the sign-extension shift we applied on read
        samples_i32 = (samples.astype(np.int32) << 8)
        # View as uint8 and take first 3 bytes of each 4-byte group (little-endian)
        raw_u8 = samples_i32.view(np.uint8).reshape(-1, 4)
        # The 3 least-significant bytes in little-endian order are at indices 0, 1, 2
        raw_bytes = raw_u8[:, 0:3].tobytes()
    elif sampwidth == 4:
        raw_samples = samples.astype(np.int32)
        raw_bytes = raw_samples.tobytes()

    buf = io.BytesIO()
    wf = wave.open(buf, "wb")
    wf.setnchannels(meta["n_channels"])
    wf.setsampwidth(sampwidth)
    wf.setframerate(meta["framerate"])
    wf.writeframes(raw_bytes)
    wf.close()

    return buf.getvalue()


def capacity_bits(n_samples: int, bits_per_sample: int) -> int:
    """Return the total number of bits that can be embedded.

    Parameters
    ----------
    n_samples : int
        Total number of audio samples (all channels).
    bits_per_sample : int
        Number of LSBs used per sample.

    Returns
    -------
    int
        Total embeddable bit capacity.
    """
    return n_samples * bits_per_sample

def convert_to_wav(data: bytes, filename: str = "input.wav") -> bytes:
    """Convert any audio file to PCM WAV format.

    If the input is already a valid PCM WAV, returns it unchanged.
    For other formats (MP3, OGG, FLAC, etc.), converts using ffmpeg.

    Parameters
    ----------
    data : bytes
        Raw audio file bytes (any supported format).
    filename : str
        Original filename (used to determine format from extension).

    Returns
    -------
    bytes
        PCM WAV file bytes.

    Raises
    ------
    AudioValidationError
        If the file cannot be converted.
    """
    import shutil
    import subprocess
    import tempfile

    # Check if it's already a valid PCM WAV
    try:
        buf = io.BytesIO(data)
        wf = wave.open(buf, "rb")
        comptype = wf.getcomptype()
        sampwidth = wf.getsampwidth()
        n_frames = wf.getnframes()
        wf.close()
        if comptype == "NONE" and sampwidth in (1, 2, 3, 4) and n_frames > 0:
            return data  # Already valid PCM WAV
    except (wave.Error, EOFError, Exception):
        pass  # Not a valid WAV, try conversion

    # Check that ffmpeg is available
    if not shutil.which("ffmpeg"):
        raise AudioValidationError(
            "ffmpeg is required for non-WAV audio format support. "
            "Install it with: brew install ffmpeg"
        )

    # Convert using ffmpeg via subprocess
    # Write input to a temp file, convert to WAV, read output
    try:
        ext = ""
        if "." in filename:
            ext = "." + filename.rsplit(".", 1)[-1].lower()

        with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as in_f:
            in_f.write(data)
            in_path = in_f.name

        out_path = in_path + ".wav"

        result = subprocess.run(
            [
                "ffmpeg", "-y",
                "-i", in_path,
                "-acodec", "pcm_s16le",
                "-ar", "44100",
                out_path,
            ],
            capture_output=True,
            timeout=60,
        )

        if result.returncode != 0:
            stderr = result.stderr.decode("utf-8", errors="replace")
            raise AudioValidationError(
                f"ffmpeg conversion failed: {stderr[:500]}"
            )

        with open(out_path, "rb") as f:
            wav_bytes = f.read()

        # Clean up temp files
        import os
        os.unlink(in_path)
        os.unlink(out_path)

        return wav_bytes

    except AudioValidationError:
        raise
    except subprocess.TimeoutExpired:
        raise AudioValidationError("Audio conversion timed out (60s limit).")
    except Exception as exc:
        raise AudioValidationError(
            f"Cannot convert audio file: {exc}. "
            "Make sure the file is a valid audio file."
        ) from exc

