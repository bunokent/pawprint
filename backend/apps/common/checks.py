"""Startup system checks — fail fast on a misconfigured private storage root."""

from __future__ import annotations

import os
from pathlib import Path

from django.conf import settings
from django.core.checks import Error, Warning


def check_private_storage_root(app_configs: object = None, **kwargs: object) -> list[Error]:
    """PRIVATE_STORAGE_ROOT must be writable by the current user.

    A root-owned or read-only private root only surfaces at upload time as a
    StorageUnavailableError (HTTP 502) — this check turns it into a loud startup error.
    """
    root = Path(settings.PRIVATE_STORAGE_ROOT)
    if root.exists():
        writable = os.access(root, os.W_OK | os.X_OK)
        parent = root
    else:
        parent = root.parent
        writable = parent.is_dir() and os.access(parent, os.W_OK | os.X_OK)
    if writable:
        return []
    return [
        Error(
            f"PRIVATE_STORAGE_ROOT {root} is not writable by user "
            f"'{os.environ.get('USER', 'current')}' — uploads would fail with 502. "
            f"Fix ownership, e.g. `chown -R $USER {parent}` (and `chmod 700 {root}`).",
            hint="Private media needs a writable, user-owned directory (0700).",
            id="common.E001",
        )
    ]


def check_google_oauth_credentials(app_configs: object = None, **kwargs: object) -> list[Warning]:
    """Warn if Google OAuth client id/secret are using default dev values.

    If backend/.env isn't loaded (python-dotenv missing or not run), the
    defaults below are used and Google will reject the OAuth flow — surfacing
    as "Could not reach Google sign-in" on the frontend.
    """
    providers = getattr(settings, "SOCIALACCOUNT_PROVIDERS", {})
    google_cfg = providers.get("google", {})
    app = google_cfg.get("APP", {})
    client_id = app.get("client_id", "")
    secret = app.get("secret", "")

    warnings: list[Warning] = []
    if client_id == "dev-google-client-id":
        warnings.append(
            Warning(
                "GOOGLE_CLIENT_ID is not set — using default dev value. "
                "Google OAuth sign-in will fail. Set GOOGLE_CLIENT_ID in backend/.env "
                "or as an environment variable.",
                hint="cp backend/.env.example backend/.env and fill in GOOGLE_CLIENT_ID.",
                id="common.W001",
            )
        )
    if secret == "dev-google-client-secret":
        warnings.append(
            Warning(
                "GOOGLE_CLIENT_SECRET is not set — using default dev value. "
                "Google OAuth sign-in will fail. Set GOOGLE_CLIENT_SECRET in backend/.env "
                "or as an environment variable.",
                hint="cp backend/.env.example backend/.env and fill in GOOGLE_CLIENT_SECRET.",
                id="common.W002",
            )
        )
    return warnings
