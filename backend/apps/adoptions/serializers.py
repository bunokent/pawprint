"""Adoption application serializers."""

from __future__ import annotations

import uuid

from rest_framework import serializers

from apps.common import storage
from apps.flyers.models import Flyer
from apps.pets.models import Pet
from apps.users.models import User

from .models import AdoptionApplication


class PetSummarySerializer(serializers.ModelSerializer[Pet]):
    photo_url = serializers.SerializerMethodField()

    class Meta:
        model = Pet
        fields = ["id", "name", "species", "breed", "color", "photo_path", "photo_url"]

    def get_photo_url(self, obj: Pet) -> str:
        if obj.photo_path:
            return storage.signed_url(obj.photo_path)
        return ""


class FlyerSummarySerializer(serializers.ModelSerializer[Flyer]):
    pet = PetSummarySerializer(read_only=True)

    class Meta:
        model = Flyer
        fields = ["id", "mode", "pet"]


class ApplicantSummarySerializer(serializers.ModelSerializer[User]):
    class Meta:
        model = User
        fields = ["id", "email", "display_name"]


class AdoptionApplicationSerializer(serializers.ModelSerializer[AdoptionApplication]):
    """Read serializer for adoption applications."""

    flyer = FlyerSummarySerializer(read_only=True)
    applicant = ApplicantSummarySerializer(read_only=True)

    class Meta:
        model = AdoptionApplication
        fields = [
            "id", "flyer", "applicant", "message", "home_type", "has_yard",
            "experience_with_pets", "other_pets", "children_in_home", "status",
            "created_at", "updated_at",
        ]
        read_only_fields = fields


class AdoptionApplicationCreateSerializer(serializers.ModelSerializer[AdoptionApplication]):
    """Write serializer for creating an application."""

    flyer_id = serializers.UUIDField(write_only=True)

    class Meta:
        model = AdoptionApplication
        fields = [
            "flyer_id", "message", "home_type", "has_yard",
            "experience_with_pets", "other_pets", "children_in_home",
        ]

    def validate_flyer_id(self, value: uuid.UUID) -> uuid.UUID:
        try:
            flyer = Flyer.objects.get(pk=value)
        except Flyer.DoesNotExist:
            raise serializers.ValidationError("Flyer not found.") from None
        if flyer.mode != Flyer.Mode.OUTREACH:
            raise serializers.ValidationError("Can only apply to adoptable (outreach) flyers.")
        if flyer.status != Flyer.Status.ACTIVE:
            raise serializers.ValidationError("This flyer is not active.")
        applicant = self.context["request"].user
        if AdoptionApplication.objects.filter(flyer=flyer, applicant=applicant).exists():
            raise serializers.ValidationError(
                "You have already applied to adopt this pet."
            )
        return value

    def create(self, validated_data: dict) -> AdoptionApplication:
        flyer_id = validated_data.pop("flyer_id")
        flyer = Flyer.objects.get(pk=flyer_id)
        return AdoptionApplication.objects.create(  # type: ignore[attr-defined]
            flyer=flyer,
            applicant=self.context["request"].user,
            **validated_data,
        )


class AdoptionApplicationActionSerializer(serializers.Serializer):
    """Serializer for accept/reject action."""

    status = serializers.ChoiceField(choices=["accepted", "rejected"])
