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
                from django.conf import settings

                owner = application.flyer.creator
                pet = application.flyer.pet
                applicant = application.applicant
                if owner.email:
                    subject = f"New adoption application for {pet.name or 'your pet'}"
                    from apps.common.email import send_html_mail

                    send_html_mail(
                    subject=subject,
                    template_name="emails/adoption_application_received.html",
                    context={
                        "email_headline": "New adoption application",
                        "email_subhead": (
                            f"{applicant.display_name or applicant.email} "
                            f"wants to adopt {pet.name or 'your pet'}."
                        ),
                        "email_kicker": "PawPrint · Adoption",
                        "owner_name": owner.display_name or "PawPrint member",
                        "pet_name": pet.name or "your pet",
                        "applicant_name": applicant.display_name or applicant.email,
                        "message": application.message or "",
                        "home_type": application.home_type.replace("_", " ").title() if application.home_type else "Not specified",
                        "has_yes_no": "Yes" if application.has_yard else "No",
                        "other_pets_yes_no": "Yes" if application.other_pets else "No",
                        "children_yes_no": "Yes" if application.children_in_home else "No",
                        "cta_url": getattr(settings, "FRONTEND_BASE_URL", "http://localhost:5173") + "/my-flyers/applications",
                        "cta_label": "Review applications",
                        "footer_note": "PawPrint · pawprint.example — you're receiving this because you listed a pet for adoption.",
                    },
                    to=[owner.email],
                )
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
            application = AdoptionApplication.objects.select_related("flyer").get(  # type: ignore[attr-defined]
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
            from .tasks import notify_owner_of_acceptance

            # Confirm to the owner that they accepted an adopter.
            notify_owner_of_acceptance.delay(str(application.id))
            for rejected_id in rejected_ids:
                notify_applicant_of_outcome.delay(rejected_id)
        return Response(AdoptionApplicationSerializer(application).data)


class AdoptionApplicationContactView(APIView):
    """Owner requests contact with an applicant — sends them an email."""

    permission_classes = [IsAuthenticated]

    def post(self, request: Request, pk: uuid.UUID) -> Response:
        try:
            application = AdoptionApplication.objects.select_related(  # type: ignore[attr-defined]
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

        try:
            send_owner_contact_email.delay(str(application.id))
        except Exception:
            # Celery may not be running in dev — send synchronously so the
            # applicant still gets the contact email via Mailpit.
            from django.conf import settings

            owner = application.flyer.creator
            pet = application.flyer.pet
            applicant = application.applicant
            if not applicant.email:
                return Response(
                    {
                        "error": {
                            "code": "no_email",
                            "message": "The applicant has no email address on file.",
                        }
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
            subject = f"PawPrint: The owner of {pet.name or 'a pet'} would like to contact you"
            from apps.common.email import send_html_mail

            try:
                send_html_mail(
                    subject=subject,
                    template_name="emails/adoption_update.html",
                    context={
                        "email_headline": "The owner would like to contact you",
                        "email_subhead": f"The owner of {pet.name or 'a pet'} would like to talk about your adoption application.",
                        "email_kicker": "PawPrint · Adoption",
                        "pet_name": pet.name or "a pet",
                        "cta_url": getattr(settings, "FRONTEND_BASE_URL", "http://localhost:5173") + "/my-flyers/applications",
                        "cta_label": "View applications",
                        "footer_note": "PawPrint · pawprint.example — reply to this email to start the conversation.",
                    },
                    to=[applicant.email],
                )
            except Exception as exc:
                return Response(
                    {
                        "error": {
                            "code": "email_send_failed",
                            "message": f"Failed to send contact email: {exc}",
                        }
                    },
                    status=status.HTTP_500_INTERNAL_SERVER_ERROR,
                )
        return Response({"message": "Contact email sent to the applicant."})
