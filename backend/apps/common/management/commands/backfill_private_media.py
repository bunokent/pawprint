"""One-time local backfill: restore private objects from an old media root.

Two steps:

1. Copy every DB-referenced object that is missing from ``PRIVATE_STORAGE_ROOT``
   out of ``--source`` (default ``backend/.test-media``), preserving its key.
2. Re-key legacy pet photos ``pets/photos/{user}/{uuid}.jpg`` to the current
   ``flyers/{user}/{category}/{uuid}.jpg`` layout (moving the bytes and the
   ``_thumb.jpg`` sibling, and updating ``Pet.photo_path`` / ``PetPhoto.photo_path``).

Run after moving off a root-owned or test media root:
``python manage.py backfill_private_media``.
"""

from __future__ import annotations

import re
from pathlib import Path

from django.conf import settings
from django.core.files.storage import Storage
from django.core.management.base import BaseCommand

from apps.common import storage
from apps.flyers.models import Flyer
from apps.pets.models import Pet, PetPhoto
from apps.users.models import User

LEGACY_PHOTO_RE = re.compile(r"^pets/photos/([0-9a-fA-F-]{36})/([0-9a-fA-F-]{36})\.jpg$")


def referenced_keys() -> list[str]:
    """Every storage key currently referenced by a database row."""
    keys: list[str] = []
    keys += list(Pet.objects.exclude(photo_path="").values_list("photo_path", flat=True))
    keys += list(PetPhoto.objects.values_list("photo_path", flat=True))
    keys += list(User.objects.exclude(avatar_path="").values_list("avatar_path", flat=True))
    keys += list(Flyer.objects.exclude(export_pdf_path="").values_list("export_pdf_path", flat=True))
    keys += list(Flyer.objects.exclude(export_png_path="").values_list("export_png_path", flat=True))
    return [key for key in keys if key]


def category_for_pet(pet: Pet) -> str:
    """Storage folder for a pet's photo, from its flyer mode (default ``losts``)."""
    flyer = pet.flyers.first()
    return storage.flyer_category(flyer.mode) if flyer else "losts"


def move_object(store: Storage, old_key: str, new_key: str, source_root: Path) -> bool:
    """Move one object to a new key, pulling bytes from source_root if needed."""
    if not store.exists(old_key):
        src = source_root / old_key
        if not src.is_file():
            return False
        storage.upload_bytes(old_key, src.read_bytes())
    storage.upload_bytes(new_key, storage.read_bytes(old_key))
    store.delete(old_key)
    return True


class Command(BaseCommand):
    help = "Backfill PRIVATE_STORAGE_ROOT from an old media root and re-key legacy pet photo keys."

    def add_arguments(self, parser) -> None:  # noqa: ANN001
        parser.add_argument(
            "--source",
            default=str(settings.BASE_DIR / ".test-media"),
            help="Old media root to copy missing objects from (default: backend/.test-media).",
        )

    def handle(self, *args: object, **options: object) -> None:
        source_root = Path(str(options["source"])).resolve()
        store = storage.get_storage()

        copied = 0
        for key in referenced_keys():
            if not store.exists(key) and (source_root / key).is_file():
                storage.upload_bytes(key, (source_root / key).read_bytes())
                copied += 1
        self.stdout.write(f"copied {copied} missing object(s) from {source_root}")

        # Re-key Pet.photo_path first so PetPhoto rows pointing at the same old key
        # reuse the mapping instead of trying to move the file twice.
        old_to_new: dict[str, str] = {}
        for pet in Pet.objects.exclude(photo_path=""):
            match = LEGACY_PHOTO_RE.match(pet.photo_path)
            if not match:
                continue
            user_id, photo_id = match.group(1), match.group(2)
            new_key = storage.pet_photo_key(user_id, category_for_pet(pet), photo_id)
            if move_object(store, pet.photo_path, new_key, source_root):
                thumb_old = pet.photo_path[: -len(".jpg")] + "_thumb.jpg"
                thumb_new = new_key[: -len(".jpg")] + "_thumb.jpg"
                if store.exists(thumb_old) or (source_root / thumb_old).is_file():
                    move_object(store, thumb_old, thumb_new, source_root)
                old_to_new[pet.photo_path] = new_key
                pet.photo_path = new_key
                pet.save(update_fields=["photo_path"])

        rekeyed = 0
        for photo in PetPhoto.objects.all():
            old_key = photo.photo_path
            if old_key in old_to_new:
                photo.photo_path = old_to_new[old_key]
            else:
                match = LEGACY_PHOTO_RE.match(old_key)
                if not match:
                    continue
                user_id, photo_id = match.group(1), match.group(2)
                new_key = storage.pet_photo_key(user_id, category_for_pet(photo.pet), photo_id)
                if not move_object(store, old_key, new_key, source_root):
                    continue
                old_to_new[old_key] = new_key
                photo.photo_path = new_key
            photo.save(update_fields=["photo_path"])
            rekeyed += 1

        self.stdout.write(f"re-keyed {rekeyed} pet photo row(s) to flyers/{{user}}/{{category}}/{{uuid}}.jpg")
