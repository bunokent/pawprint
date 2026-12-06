"""Adoption application model."""

import uuid

from django.db import models
from django.db.models import Index


class AdoptionApplication(models.Model):
    """An adopter's application to adopt a pet from an outreach flyer."""

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        ACCEPTED = "accepted", "Accepted"
        REJECTED = "rejected", "Rejected"

    class HomeType(models.TextChoices):
        HOUSE = "house", "House"
        APARTMENT = "apartment", "Apartment"
        CONDO = "condo", "Condo"
        OTHER = "other", "Other"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    flyer = models.ForeignKey(
        "flyers.Flyer",
        on_delete=models.CASCADE,
        related_name="applications",
        help_text="The outreach flyer this application is for.",
    )
    applicant = models.ForeignKey(
        "users.User",
        on_delete=models.CASCADE,
        related_name="adoption_applications",
        help_text="The user who submitted this application.",
    )
    message = models.TextField(blank=True, help_text="Optional message from the applicant.")
    home_type = models.CharField(
        max_length=16,
        choices=HomeType.choices,
        blank=True,
        help_text="Type of home the pet would live in.",
    )
    has_yard = models.BooleanField(
        default=False,
        help_text="Whether the home has a yard.",
    )
    experience_with_pets = models.TextField(
        blank=True,
        help_text="Applicant's experience with pets.",
    )
    other_pets = models.BooleanField(
        default=False,
        help_text="Whether the applicant has other pets.",
    )
    children_in_home = models.BooleanField(
        default=False,
        help_text="Whether there are children in the home.",
    )
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.PENDING,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "adoptions_adoptionapplication"
        indexes = [
            Index(fields=["flyer", "status"], name="adopt_app_flyer_status_idx"),
            Index(fields=["applicant", "-created_at"], name="adopt_app_applicant_idx"),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["flyer", "applicant"],
                name="adopt_app_unique_flyer_app",
            ),
        ]

    def __str__(self) -> str:
        pet_name = self.flyer.pet.name or "pet"
        return f"{self.applicant.email} → {pet_name} ({self.status})"
