"""LSB steganography decoder.

Extracts hidden messages from WAV files encoded with the encoder module.
See encoder.py for wire format documentation.
"""

import struct

import numpy as np

from app.exceptions import AudioValidationError, DecodeError
from app.services import crypto, wav_utils


def decode(
    wav_bytes: bytes,
    password: str | None = None,
    bits_per_sample: int = 1,
) -> str:
    """Decode a secret message from a WAV file.

    Parameters
    ----------
    wav_bytes : bytes
        WAV file bytes (presumably with a hidden message).
    password : str or None
        Password for AES decryption (if the message was encrypted).
    bits_per_sample : int
        Number of LSBs per sample used during encoding (1–4).

    Returns
    -------
    str
        The decoded secret message.

    Raises
    ------
    AudioValidationError
        If bits_per_sample is invalid.
    DecodeError
        If no valid message can be extracted.
    EncryptionError
        If decryption fails (wrong password or corrupted data).
    """
    # Validate bits_per_sample
    if not (1 <= bits_per_sample <= 4):
        raise AudioValidationError(
            f"bits_per_sample must be between 1 and 4, got {bits_per_sample}."
        )

    # Read samples
    samples, meta = wav_utils.validate_and_read(wav_bytes)
    n_samples = len(samples)
    mask = (1 << bits_per_sample) - 1

    def extract_bits(start_bit: int, n_bits: int) -> list[int]:
        """Extract n_bits starting from start_bit in the embedded bit stream.

        Parameters
        ----------
        start_bit : int
            Starting bit index in the overall bit stream.
        n_bits : int
            Number of bits to extract.

        Returns
        -------
        list[int]
            List of 0s and 1s.

        Raises
        ------
        DecodeError
            If extraction goes out of bounds.
        """
        bits = []
        for i in range(n_bits):
            global_bit_idx = start_bit + i
            sample_idx = global_bit_idx // bits_per_sample
            bit_pos_in_chunk = global_bit_idx % bits_per_sample

            if sample_idx >= n_samples:
                raise DecodeError(
                    "Reached end of audio data while extracting hidden message. "
                    "The file may not contain a hidden message, or the wrong "
                    "bit depth was specified."
                )

            # MSB-first within chunk: bit_pos_in_chunk=0 is the highest LSB
            shift = (bits_per_sample - 1) - bit_pos_in_chunk
            bit_val = (int(samples[sample_idx]) & mask) >> shift & 1
            bits.append(bit_val)

        return bits

    # Extract 32-bit header (message byte length)
    header_bits = extract_bits(0, 32)
    msg_len = 0
    for bit in header_bits:
        msg_len = (msg_len << 1) | bit

    # Sanity checks
    if msg_len == 0:
        raise DecodeError(
            "Decoded message length is zero — the file may not contain a hidden message."
        )

    if msg_len > 100_000_000:
        raise DecodeError(
            f"Decoded length ({msg_len} bytes) exceeds sanity limit (100 MB). "
            "The file likely does not contain a hidden message, or the wrong "
            "bit depth was specified."
        )

    # Extract payload bits
    payload_bits = extract_bits(32, msg_len * 8)

    # Convert bits to bytes
    payload_bytes = bytearray()
    for i in range(0, len(payload_bits), 8):
        byte_val = 0
        for bit in payload_bits[i : i + 8]:
            byte_val = (byte_val << 1) | bit
        payload_bytes.append(byte_val)

    payload_bytes = bytes(payload_bytes)

    # Decrypt if password provided
    if password:
        payload_bytes = crypto.decrypt(payload_bytes, password)

    # Decode UTF-8
    try:
        return payload_bytes.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise DecodeError(
            "Failed to decode message as UTF-8. The file may not contain a hidden message, "
            "the wrong bit depth was specified, or a password is required."
        ) from exc
