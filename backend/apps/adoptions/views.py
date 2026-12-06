"""Adoption application views."""

from __future__ import annotations

import uuid

from rest_framework import generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import AdoptionApplication
from .serializers import (
    AdoptionApplicationActionSerializer,
    AdoptionApplicationCreateSerializer,
    AdoptionApplicationSerializer,
)
from .services import AdoptionApplicationService


class AdoptionApplicationCreateView(APIView):
    """Adopter applies to adopt a pet from an outreach (adoption) flyer."""

    permission_classes = [IsAuthenticated]

    def post(self, request: Request) -> Response:
        try:
            serializer = AdoptionApplicationCreateSerializer(
                data=request.data, context={"request": request}
            )
            serializer.is_valid(raise_exception=True)
            application = serializer.save()
            # Notify the pet owner via email (async via Celery, falls back to sync send).
            try:
                from .tasks import notify_owner_of_application

                notify_owner_of_application.delay(str(application.id))
            except Exception:
                # Celery may not be running in dev — send synchronously so the
                # owner still gets the notification email via Mailpit.
                from django.core.mail import send_mail
                from django.conf import settings

                try:
                    owner = application.flyer.creator
                    pet = application.flyer.pet
                    subject = f"New adoption application for {pet.name or 'your pet'}"
                    message = (
                        f"Hi {owner.display_name or 'PawPrint member'},\n\n"
                        f"{application.applicant.display_name or application.applicant.email} "
                        f"has applied to adopt {pet.name or 'your pet'}.\n\n"
                        f"Application message: {application.message or '(no message)'}\n\n"
                        f"Review applications: {getattr(settings, 'FRONTEND_BASE_URL', 'http://localhost:5173')}/my-flyers/applications\n\n"
                        "— PawPrint"
                    )
                    send_mail(
                        subject,
                        message,
                        getattr(settings, "DEFAULT_FROM_EMAIL", None),
                        [owner.email],
                    )
                except Exception:
                    pass
            return Response(
                AdoptionApplicationSerializer(application).data,
                status=status.HTTP_201_CREATED,
            )
        except ValidationError as exc:
            # Return clean field-level validation errors (e.g. duplicate application).
            return Response(
                {"error": {"code": "validation_error", "message": "Validation failed.", "fields": exc.detail}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except Exception as exc:
            return Response(
                {"error": {"code": "apply_error", "message": str(exc)}},
                status=status.HTTP_400_BAD_REQUEST,
            )


class MyAdoptionApplicationsView(generics.ListAPIView):
    """The authenticated adopter's own applications, newest first."""

    permission_classes = [IsAuthenticated]
    serializer_class = AdoptionApplicationSerializer

    def get_queryset(self):
        return (
            AdoptionApplication.objects.filter(applicant=self.request.user)
            .select_related("flyer__pet", "applicant")
            .order_by("-created_at")
        )


class AdoptionApplicationReviewListView(generics.ListAPIView):
    """Owner sees applications for their own outreach flyers."""

    permission_classes = [IsAuthenticated]
    serializer_class = AdoptionApplicationSerializer

    def get_queryset(self):
        queryset = (
            AdoptionApplication.objects.filter(flyer__creator=self.request.user)
            .select_related("flyer__pet", "applicant")
            .order_by("-created_at")
        )
        flyer_id = self.request.query_params.get("flyer")
        if flyer_id:
            queryset = queryset.filter(flyer_id=flyer_id)
        return queryset


class AdoptionApplicationActionView(APIView):
    """Owner accepts or rejects one application. Only one acceptance per pet."""

    permission_classes = [IsAuthenticated]

    def post(self, request: Request, pk: uuid.UUID) -> Response:
        try:
            application = AdoptionApplication.objects.select_related("flyer").get(
                pk=pk
            )
        except AdoptionApplication.DoesNotExist:
            return Response(
                {"error": {"code": "not_found", "message": "Application not found."}},
                status=status.HTTP_404_NOT_FOUND,
            )
        if application.flyer.creator_id != request.user.pk:
            return Response(
                {
                    "error": {
                        "code": "forbidden",
                        "message": "You are not the owner of this pet.",
                    }
                },
                status=status.HTTP_403_FORBIDDEN,
            )
        serializer = AdoptionApplicationActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        new_status = serializer.validated_data["status"]
        try:
            rejected_ids = AdoptionApplicationService.decide(
                application, new_status
            )
        except ValueError as exc:
            return Response(
                {"error": {"code": "application_error", "message": str(exc)}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        # Notify the decided applicant (acceptance or rejection email).
        from .tasks import notify_applicant_of_outcome

        notify_applicant_of_outcome.delay(str(application.id))
        # Notify every other applicant that was auto-rejected because this one
        # was accepted (so they know the pet is no longer available).
        if new_status == AdoptionApplication.Status.ACCEPTED:
            for rejected_id in rejected_ids:
                notify_applicant_of_outcome.delay(rejected_id)
        return Response(AdoptionApplicationSerializer(application).data)


class AdoptionApplicationContactView(APIView):
    """Owner requests contact with an applicant — sends them an email."""

    permission_classes = [IsAuthenticated]

    def post(self, request: Request, pk: uuid.UUID) -> Response:
        try:
            application = AdoptionApplication.objects.select_related(
                "flyer", "applicant"
            ).get(pk=pk)
        except AdoptionApplication.DoesNotExist:
            return Response(
                {"error": {"code": "not_found", "message": "Application not found."}},
                status=status.HTTP_404_NOT_FOUND,
            )
        if application.flyer.creator_id != request.user.pk:
            return Response(
                {
                    "error": {
                        "code": "forbidden",
                        "message": "You are not the owner of this pet.",
                    }
                },
                status=status.HTTP_403_FORBIDDEN,
            )
        from .tasks import send_owner_contact_email

        send_owner_contact_email.delay(str(application.id))
        return Response({"message": "Contact email sent to the applicant."})
