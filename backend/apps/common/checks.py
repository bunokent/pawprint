"""Startup system checks — fail fast on a misconfigured private storage root."""

from __future__ import annotations

import os
from pathlib import Path

from django.conf import settings
from django.core.checks import Error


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
