"""Authenticator-app codes (TOTP, RFC 6238 with RFC 4226's HOTP): six digits, a new one every 30 seconds,
HMAC-SHA1. These are the defaults every authenticator app (Aegis, Google Authenticator, 1Password, Bitwarden...)
uses, so the app needs only the secret. Standard library only.

    secret = new_secret()                     # base32, shown once to the administrator
    provisioning_uri(secret, "a@example.test")   # otpauth:// address for a QR code or a manual entry
    verify(secret, "123456")                  # the 30-second step the code belongs to, or None
"""

import base64
import hashlib
import hmac
import secrets
import struct
import time
from urllib.parse import quote

DIGITS = 6
PERIOD = 30
WINDOW = 1          # also accept the code from one step before or after (clocks drift; typing takes time)


def new_secret():
    """160 random bits (RFC 4226's recommended length) as base32 without padding: 32 characters."""
    return base64.b32encode(secrets.token_bytes(20)).decode("ascii").rstrip("=")


def _key(secret):
    cleaned = "".join(secret.split()).upper()
    return base64.b32decode(cleaned + "=" * (-len(cleaned) % 8))


def code_at(secret, step):
    """The code for one 30-second step (RFC 4226 section 5.3: dynamic truncation)."""
    digest = hmac.new(_key(secret), struct.pack(">Q", step), hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    number = struct.unpack(">I", digest[offset:offset + 4])[0] & 0x7FFFFFFF
    return str(number % 10 ** DIGITS).zfill(DIGITS)


def current_step(now=None):
    return int((time.time() if now is None else now) // PERIOD)


def verify(secret, code, now=None):
    """The step the code matches (within WINDOW of now), or None. Compared in constant time."""
    code = "".join((code or "").split())
    if not secret or len(code) != DIGITS or not code.isdigit():
        return None
    step = current_step(now)
    found = None
    for candidate in range(step - WINDOW, step + WINDOW + 1):
        if hmac.compare_digest(code_at(secret, candidate), code):
            found = candidate
    return found


def provisioning_uri(secret, account, issuer="JobDesk"):
    """The otpauth:// address authenticator apps read (from a QR code, or typed in)."""
    label = quote(f"{issuer}:{account}", safe="@:")
    return f"otpauth://totp/{label}?secret={secret}&issuer={quote(issuer)}&algorithm=SHA1&digits={DIGITS}&period={PERIOD}"
