"""AES-256-GCM encryption layer for steganography payloads.

Wire format of encrypted blob:
    [16 bytes: PBKDF2 salt]
    [16 bytes: GCM nonce]
    [N  bytes: ciphertext]
    [16 bytes: GCM authentication tag]

Total overhead: 48 bytes on top of plaintext.
"""

import os

from Crypto.Cipher import AES
from Crypto.Protocol.KDF import PBKDF2

from app.exceptions import EncryptionError

_SALT_SIZE = 16
_NONCE_SIZE = 16
_TAG_SIZE = 16
_OVERHEAD = _SALT_SIZE + _NONCE_SIZE + _TAG_SIZE  # 48 bytes
_KDF_ITERATIONS = 200_000
_KEY_SIZE = 32  # AES-256


def _derive_key(password: str, salt: bytes) -> bytes:
    """Derive a 32-byte key from a password and salt using PBKDF2-HMAC-SHA256."""
    from Crypto.Hash import SHA256, HMAC

    return PBKDF2(
        password.encode("utf-8"),
        salt,
        dkLen=_KEY_SIZE,
        count=_KDF_ITERATIONS,
        prf=lambda p, s: HMAC.new(p, s, SHA256).digest(),
    )


def encrypt(plaintext: bytes, password: str) -> bytes:
    """Encrypt plaintext with AES-256-GCM using a password.

    Parameters
    ----------
    plaintext : bytes
        Data to encrypt.
    password : str
        Password for key derivation.

    Returns
    -------
    bytes
        Encrypted blob: salt + nonce + ciphertext + tag.
    """
    salt = os.urandom(_SALT_SIZE)
    nonce = os.urandom(_NONCE_SIZE)
    key = _derive_key(password, salt)

    cipher = AES.new(key, AES.MODE_GCM, nonce=nonce)
    ciphertext, tag = cipher.encrypt_and_digest(plaintext)

    return salt + nonce + ciphertext + tag


def decrypt(blob: bytes, password: str) -> bytes:
    """Decrypt an AES-256-GCM encrypted blob using a password.

    Parameters
    ----------
    blob : bytes
        Encrypted blob (salt + nonce + ciphertext + tag).
    password : str
        Password for key derivation.

    Returns
    -------
    bytes
        Decrypted plaintext.

    Raises
    ------
    EncryptionError
        If the blob is too short, the password is wrong, or data is corrupted.
    """
    if len(blob) < _OVERHEAD:
        raise EncryptionError(
            f"Encrypted data is too short ({len(blob)} bytes, minimum {_OVERHEAD})."
        )

    salt = blob[:_SALT_SIZE]
    nonce = blob[_SALT_SIZE : _SALT_SIZE + _NONCE_SIZE]
    tag = blob[-_TAG_SIZE:]
    ciphertext = blob[_SALT_SIZE + _NONCE_SIZE : -_TAG_SIZE]

    key = _derive_key(password, salt)

    try:
        cipher = AES.new(key, AES.MODE_GCM, nonce=nonce)
        plaintext = cipher.decrypt_and_verify(ciphertext, tag)
    except (ValueError, KeyError) as exc:
        raise EncryptionError(
            "Decryption failed — incorrect password or corrupted data."
        ) from exc

    return plaintext
