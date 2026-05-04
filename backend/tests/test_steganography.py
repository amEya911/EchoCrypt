"""Comprehensive tests for EchoCrypt steganography services.

Covers round-trip encoding/decoding, error handling, edge cases,
and metadata preservation for all supported formats and configurations.
"""

import io
import math
import struct
import wave

import numpy as np
import pytest

from app.exceptions import (
    AudioValidationError,
    CapacityError,
    DecodeError,
    EncryptionError,
)
from app.services import decoder, encoder
from app.services import wav_utils


# ---------------------------------------------------------------------------
# Test fixture helper
# ---------------------------------------------------------------------------


def make_wav(
    n_frames: int = 44100,
    sampwidth: int = 2,
    n_channels: int = 1,
    freq: float = 440.0,
    sample_rate: int = 44100,
) -> bytes:
    """Generate a sine-wave WAV file and return it as bytes.

    Parameters
    ----------
    n_frames : int
        Number of audio frames.
    sampwidth : int
        Sample width in bytes (1, 2, 3, or 4).
    n_channels : int
        Number of channels.
    freq : float
        Frequency of the sine wave in Hz.
    sample_rate : int
        Sample rate in Hz.

    Returns
    -------
    bytes
        Complete WAV file as bytes.
    """
    buf = io.BytesIO()
    wf = wave.open(buf, "wb")
    wf.setnchannels(n_channels)
    wf.setsampwidth(sampwidth)
    wf.setframerate(sample_rate)

    # Determine amplitude based on sample width
    if sampwidth == 1:
        # 8-bit unsigned: 0–255, center at 128
        max_val = 127
        center = 128
    elif sampwidth == 2:
        max_val = 16000
        center = 0
    elif sampwidth == 3:
        max_val = 4_000_000
        center = 0
    elif sampwidth == 4:
        max_val = 1_000_000_000
        center = 0

    frames = bytearray()
    for frame_idx in range(n_frames):
        for ch in range(n_channels):
            t = frame_idx / sample_rate
            val = int(max_val * math.sin(2 * math.pi * freq * t)) + center

            if sampwidth == 1:
                frames.append(val & 0xFF)
            elif sampwidth == 2:
                frames.extend(struct.pack("<h", val))
            elif sampwidth == 3:
                # Pack as 3 little-endian bytes
                val_clamped = val & 0xFFFFFF
                frames.append(val_clamped & 0xFF)
                frames.append((val_clamped >> 8) & 0xFF)
                frames.append((val_clamped >> 16) & 0xFF)
            elif sampwidth == 4:
                frames.extend(struct.pack("<i", val))

    wf.writeframes(bytes(frames))
    wf.close()
    return buf.getvalue()


# ---------------------------------------------------------------------------
# Round-trip tests
# ---------------------------------------------------------------------------


class TestRoundTrip:
    """Encode then decode, assert exact message match."""

    def test_basic_ascii(self):
        """Basic ASCII message round-trip."""
        wav_data = make_wav()
        msg = "Hello, this is a secret message!"
        encoded = encoder.encode(wav_data, msg)
        result = decoder.decode(encoded)
        assert result == msg

    def test_unicode_emoji_cjk_cyrillic(self):
        """Unicode round-trip with emoji, CJK, and Cyrillic characters."""
        wav_data = make_wav()
        msg = "Привет 🌍 你好世界 émojis: 🎵🔐"
        encoded = encoder.encode(wav_data, msg)
        result = decoder.decode(encoded)
        assert result == msg

    def test_2bit_lsb(self):
        """Round-trip with 2-bit LSB depth."""
        wav_data = make_wav()
        msg = "Two-bit encoding test!"
        encoded = encoder.encode(wav_data, msg, bits_per_sample=2)
        result = decoder.decode(encoded, bits_per_sample=2)
        assert result == msg

    def test_4bit_lsb(self):
        """Round-trip with 4-bit LSB depth."""
        wav_data = make_wav()
        msg = "Four-bit encoding test!"
        encoded = encoder.encode(wav_data, msg, bits_per_sample=4)
        result = decoder.decode(encoded, bits_per_sample=4)
        assert result == msg

    def test_with_password(self):
        """Round-trip with AES-256-GCM encryption."""
        wav_data = make_wav()
        msg = "Encrypted secret message"
        password = "hunter2"
        encoded = encoder.encode(wav_data, msg, password=password)
        result = decoder.decode(encoded, password=password)
        assert result == msg

    def test_long_message_near_capacity(self):
        """Large message that uses most of the available capacity."""
        wav_data = make_wav(n_frames=44100)
        # At 1-bit depth, 44100 samples = 44100 bits
        # Minus 32 header bits = 44068 bits = 5508 bytes
        msg = "A" * 5000  # comfortably within capacity
        encoded = encoder.encode(wav_data, msg)
        result = decoder.decode(encoded)
        assert result == msg

    def test_stereo_wav(self):
        """Round-trip with stereo (2-channel) WAV."""
        wav_data = make_wav(n_channels=2)
        msg = "Stereo hidden message"
        encoded = encoder.encode(wav_data, msg)
        result = decoder.decode(encoded)
        assert result == msg

    def test_8bit_pcm(self):
        """Round-trip with 8-bit PCM WAV."""
        wav_data = make_wav(sampwidth=1)
        msg = "Eight-bit audio message"
        encoded = encoder.encode(wav_data, msg)
        result = decoder.decode(encoded)
        assert result == msg

    def test_password_with_4bit(self):
        """Password + 4-bit LSB combined round-trip."""
        wav_data = make_wav()
        msg = "Encrypted 4-bit message! 🔒"
        password = "securePass123!"
        encoded = encoder.encode(wav_data, msg, password=password, bits_per_sample=4)
        result = decoder.decode(encoded, password=password, bits_per_sample=4)
        assert result == msg


# ---------------------------------------------------------------------------
# Error / edge-case tests
# ---------------------------------------------------------------------------


class TestErrors:
    """Test error handling and edge cases."""

    def test_empty_message(self):
        """Empty message should raise AudioValidationError."""
        wav_data = make_wav()
        with pytest.raises(AudioValidationError):
            encoder.encode(wav_data, "")

    def test_message_too_large(self):
        """Message larger than capacity should raise CapacityError."""
        # Very short WAV: only 100 frames = 100 bits at 1-bit = 12 bytes minus header
        wav_data = make_wav(n_frames=100)
        msg = "A" * 1000  # way more than 8 bytes capacity
        with pytest.raises(CapacityError):
            encoder.encode(wav_data, msg)

    def test_non_wav_bytes(self):
        """Random bytes (not a WAV) should raise AudioValidationError."""
        with pytest.raises(AudioValidationError):
            encoder.encode(b"this is not a wav file", "test")

    def test_wrong_bits_per_sample_on_decode(self):
        """Decoding with wrong depth should raise DecodeError."""
        wav_data = make_wav()
        msg = "Encoded at 2 bits"
        encoded = encoder.encode(wav_data, msg, bits_per_sample=2)
        with pytest.raises(DecodeError):
            decoder.decode(encoded, bits_per_sample=1)

    def test_wrong_password(self):
        """Wrong password should raise EncryptionError."""
        wav_data = make_wav()
        msg = "Secret"
        encoded = encoder.encode(wav_data, msg, password="correct")
        with pytest.raises(EncryptionError):
            decoder.decode(encoded, password="wrong")

    def test_unencoded_wav(self):
        """Decoding an unmodified WAV should raise DecodeError."""
        wav_data = make_wav()
        with pytest.raises(DecodeError):
            decoder.decode(wav_data)

    def test_invalid_bits_per_sample(self):
        """bits_per_sample=5 should raise AudioValidationError."""
        wav_data = make_wav()
        with pytest.raises(AudioValidationError):
            encoder.encode(wav_data, "test", bits_per_sample=5)

    def test_invalid_bits_per_sample_decode(self):
        """bits_per_sample=0 on decode should raise AudioValidationError."""
        wav_data = make_wav()
        with pytest.raises(AudioValidationError):
            decoder.decode(wav_data, bits_per_sample=0)


# ---------------------------------------------------------------------------
# Metadata preservation test
# ---------------------------------------------------------------------------


class TestMetadata:
    """Verify that encoding preserves WAV metadata exactly."""

    def test_metadata_preserved(self):
        """After encoding, framerate, n_channels, sampwidth, n_frames must be identical."""
        wav_data = make_wav(n_frames=22050, sampwidth=2, n_channels=1, sample_rate=44100)
        msg = "Metadata test"
        encoded = encoder.encode(wav_data, msg)

        _, meta_before = wav_utils.validate_and_read(wav_data)
        _, meta_after = wav_utils.validate_and_read(encoded)

        assert meta_before["framerate"] == meta_after["framerate"]
        assert meta_before["n_channels"] == meta_after["n_channels"]
        assert meta_before["sampwidth"] == meta_after["sampwidth"]
        assert meta_before["n_frames"] == meta_after["n_frames"]

    def test_metadata_preserved_stereo(self):
        """Metadata preservation for stereo WAV."""
        wav_data = make_wav(n_frames=11025, sampwidth=2, n_channels=2)
        msg = "Stereo metadata test"
        encoded = encoder.encode(wav_data, msg)

        _, meta_before = wav_utils.validate_and_read(wav_data)
        _, meta_after = wav_utils.validate_and_read(encoded)

        assert meta_before["framerate"] == meta_after["framerate"]
        assert meta_before["n_channels"] == meta_after["n_channels"]
        assert meta_before["sampwidth"] == meta_after["sampwidth"]
        assert meta_before["n_frames"] == meta_after["n_frames"]
