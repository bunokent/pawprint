"""Adoption application services — accept/reject decisions with side effects."""

from __future__ import annotations

from apps.flyers.models import Flyer
from apps.pets.models import Pet

from .models import AdoptionApplication


class AdoptionApplicationService:
    @staticmethod
    def decide(application: AdoptionApplication, new_status: str) -> list[str]:
        """Accept or reject an application. Only one acceptance per pet.

        On accept: all other pending applications for the same pet are rejected,
        the flyer is resolved, and the pet is marked adopted (removed from public).

        Returns the IDs of applications that were rejected as a side effect of
        accepting this one (so the caller can notify them).
        """
        if application.status != AdoptionApplication.Status.PENDING:
            raise ValueError("This application has already been decided.")

        rejected_ids: list[str] = []

        if new_status == AdoptionApplication.Status.ACCEPTED:
            # Capture pending applications that will be rejected before bulk-update.
            rejected_apps = AdoptionApplication.objects.filter(  # type: ignore[attr-defined]
                flyer=application.flyer,
                status=AdoptionApplication.Status.PENDING,
            ).exclude(pk=application.pk)
            rejected_ids = [str(app.pk) for app in rejected_apps]

            # Reject every other pending application for this pet.
            rejected_apps.update(
                status=AdoptionApplication.Status.REJECTED
            )
            # Remove the pet from the public browser.
            flyer: Flyer = application.flyer
            flyer.status = Flyer.Status.RESOLVED
            flyer.save(update_fields=["status", "updated_at"])
            pet = flyer.pet
            pet.status = Pet.Status.ADOPTED
            pet.save(update_fields=["status"])

        application.status = new_status
        application.save(update_fields=["status", "updated_at"])
        return rejected_ids
