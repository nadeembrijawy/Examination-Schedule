import hashlib
import hmac
import os
import secrets
import time

SECRET = (os.getenv("SECRET_KEY") or secrets.token_hex(32)).encode()
SESSION_SECONDS = 8 * 3600
MAX_ATTEMPTS, WINDOW = 8, 900


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)
    return f"{salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    salt, digest = stored.split("$")
    actual = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=2**14, r=8, p=1)
    return hmac.compare_digest(actual.hex(), digest)


def _sign(payload: str) -> str:
    return hmac.new(SECRET, payload.encode(), hashlib.sha256).hexdigest()


def make_token(username: str) -> str:
    payload = f"{username}|{int(time.time()) + SESSION_SECONDS}"
    return f"{payload}|{_sign(payload)}"


def valid_token(token: str) -> bool:
    payload, _, signature = token.rpartition("|")
    if not payload or not hmac.compare_digest(_sign(payload).encode(), signature.encode()):
        return False
    return int(payload.rpartition("|")[2]) > time.time()
