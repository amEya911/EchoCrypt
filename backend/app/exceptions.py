class AudioValidationError(Exception):
    """Raised when the input file is not a valid or supported WAV."""
    pass


class CapacityError(Exception):
    """Raised when the message is too large for the given audio file."""
    pass


class DecodeError(Exception):
    """Raised when a hidden message cannot be extracted."""
    pass


class EncryptionError(Exception):
    """Raised on wrong password or corrupted encrypted data."""
    pass
