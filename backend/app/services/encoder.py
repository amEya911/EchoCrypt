"""LSB steganography encoder.

Wire format embedded in audio samples (MSB-first per byte):
    [32 bits: big-endian uint32 — payload byte length]
    [N*8 bits: payload bytes]

Payload = AES-encrypted blob if password is given, else raw UTF-8 bytes.
"""

import struct

import numpy as np

from app.exceptions import AudioValidationError, CapacityError
from app.services import crypto, wav_utils


def encode(
    wav_bytes: bytes,
    message: str,
    password: str | None = None,
    bits_per_sample: int = 1,
) -> bytes:
    """Encode a secret message into a WAV file using LSB steganography.

    Parameters
    ----------
    wav_bytes : bytes
        Original WAV file bytes.
    message : str
        Secret UTF-8 text message to embed.
    password : str or None
        Optional password for AES-256-GCM encryption.
    bits_per_sample : int
        Number of LSBs per sample to use (1–4).

    Returns
    -------
    bytes
        Modified WAV file bytes with the hidden message.

    Raises
    ------
    AudioValidationError
        If bits_per_sample is invalid or message is empty.
    CapacityError
        If the message is too large for the audio file.
    """
    # Validate bits_per_sample
    if not (1 <= bits_per_sample <= 4):
        raise AudioValidationError(
            f"bits_per_sample must be between 1 and 4, got {bits_per_sample}."
        )

    # Validate message
    if not message:
        raise AudioValidationError("Message cannot be empty.")

    # Prepare payload
    payload = message.encode("utf-8")
    if password:
        payload = crypto.encrypt(payload, password)

    # Build bit stream: [32-bit length header] + [payload bytes]
    header = struct.pack(">I", len(payload))
    raw_bytes = header + payload

    # Convert bytes to list of bits (MSB-first per byte)
    bit_stream = []
    for byte in raw_bytes:
        for bit_pos in range(7, -1, -1):
            bit_stream.append((byte >> bit_pos) & 1)

    # Read and validate WAV
    samples, meta = wav_utils.validate_and_read(wav_bytes)

    # Check capacity
    total_capacity_bits = wav_utils.capacity_bits(len(samples), bits_per_sample)
    required_bits = len(bit_stream)

    if required_bits > total_capacity_bits:
        max_payload_bytes = (total_capacity_bits - 32) // 8
        if password:
            max_payload_bytes -= 48  # AES overhead
        raise CapacityError(
            f"Message too large: requires {required_bits} bits but only "
            f"{total_capacity_bits} bits available. "
            f"Maximum message size at {bits_per_sample}-bit depth: ~{max(0, max_payload_bytes)} bytes."
        )

    # Pad bit stream to align with bits_per_sample groups
    while len(bit_stream) % bits_per_sample != 0:
        bit_stream.append(0)

    # Embed bits into samples
    mask = (1 << bits_per_sample) - 1  # e.g. 0b11 for 2-bit

    for i in range(0, len(bit_stream), bits_per_sample):
        sample_idx = i // bits_per_sample

        # Build the chunk value (MSB-first within chunk)
        chunk_val = 0
        for j in range(bits_per_sample):
            chunk_val = (chunk_val << 1) | bit_stream[i + j]

        # Clear LSBs and set new value
        samples[sample_idx] = (samples[sample_idx] & ~np.int64(mask)) | np.int64(chunk_val)

    # Write back to WAV
    return wav_utils.write_wav(samples, meta)
