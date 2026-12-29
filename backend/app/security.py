"""Deployment-level protection: no accounts, admin API is private by default."""
import secrets
import time
from collections import defaultdict, deque
from urllib.parse import urlsplit

from fastapi import HTTPException, Request

from .config import config

LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}
_hits: dict[str, deque] = defaultdict(deque)


def require_admin(request: Request):
    if config.open_admin:
        return
    key = config.admin_api_key
    if key:
        if secrets.compare_digest(request.headers.get("x-admin-key", "").encode(), key.encode()):
            return
    else:
        # Local-only mode. Host and Origin checks stop other websites open in the same
        # browser (CSRF, DNS rebinding); forwarded headers mean a proxy is in front.
        origin = request.headers.get("origin")
        if (
            request.client
            and request.client.host in LOCAL_HOSTS
            and request.url.hostname in LOCAL_HOSTS
            and "x-forwarded-for" not in request.headers
            and "forwarded" not in request.headers
            # CORS_ORIGINS also lists websites that embed the widget: those must never
            # get admin access, so only a local dashboard origin counts.
            and (
                origin is None
                or (origin in config.cors_origins and urlsplit(origin).hostname in LOCAL_HOSTS)
            )
        ):
            return
    raise HTTPException(403, "Admin access denied")


def rate_limit(request: Request):
    # In-memory, per process: use a shared store if you run several workers.
    ip = request.client.host if request.client else "unknown"
    now = time.monotonic()
    if len(_hits) > 10_000:
        _hits.clear()
    hits = _hits[ip]
    while hits and now - hits[0] > 60:
        hits.popleft()
    if len(hits) >= config.rate_limit_per_minute:
        raise HTTPException(429, "Too many requests. Please wait a minute.")
    hits.append(now)
