"""Celery tasks for adoption application emails."""

from __future__ import annotations

from celery import shared_task

from apps.common.email import send_html_mail

from .models import AdoptionApplication


def _app_url(path: str) -> str:
    from django.conf import settings

    base = getattr(settings, "FRONTEND_BASE_URL", "http://localhost:5173")
    return base.rstrip("/") + path


def _yes_no(value: bool) -> str:
    return "Yes" if value else "No"


@shared_task(name="apps.adoptions.tasks.notify_owner_of_application", bind=True, max_retries=3)
def notify_owner_of_application(self, application_id: str) -> dict:
    """Email the pet owner when someone applies to adopt their pet."""
    try:
        application = (
            AdoptionApplication.objects.select_related(  # type: ignore[attr-defined]
                "flyer__pet", "flyer__creator", "applicant"
            )
            .get(pk=application_id)
        )
    except AdoptionApplication.DoesNotExist:
        return {"application_id": application_id, "status": "missing"}

    owner = application.flyer.creator
    pet = application.flyer.pet
    subject = f"New adoption application for {pet.name or 'your pet'}"
    send_html_mail(
        subject=subject,
        template_name="emails/adoption_application_received.html",
        context={
            "email_headline": "New adoption application",
            "email_subhead": (
                f"{application.applicant.display_name or application.applicant.email} "
                f"wants to adopt {pet.name or 'your pet'}."
            ),
            "email_kicker": "PawPrint · Adoption",
            "owner_name": owner.display_name or "PawPrint member",
            "pet_name": pet.name or "your pet",
            "applicant_name": application.applicant.display_name or application.applicant.email,
            "message": application.message or "",
            "home_type": application.home_type.replace("_", " ").title() if application.home_type else "Not specified",
            "has_yes_no": _yes_no(application.has_yard),
            "other_pets_yes_no": _yes_no(application.other_pets),
            "children_yes_no": _yes_no(application.children_in_home),
            "cta_url": _app_url("/my-flyers/applications"),
            "cta_label": "Review applications",
            "footer_note": "PawPrint · pawprint.example — you're receiving this because you listed a pet for adoption.",
        },
        to=[owner.email],
    )
    return {"application_id": application_id, "status": "owner_notified"}


@shared_task(name="apps.adoptions.tasks.notify_owner_of_acceptance", bind=True, max_retries=3)
def notify_owner_of_acceptance(self, application_id: str) -> dict:
    """Email the pet owner when they accept an adopter (confirmation + next steps)."""
    try:
        application = (
            AdoptionApplication.objects.select_related(  # type: ignore[attr-defined]
                "flyer__pet", "flyer__creator", "applicant"
            )
            .get(pk=application_id)
        )
    except AdoptionApplication.DoesNotExist:
        return {"application_id": application_id, "status": "missing"}

    owner = application.flyer.creator
    pet = application.flyer.pet
    applicant = application.applicant
    subject = f"You accepted an adopter for {pet.name or 'your pet'}"
    send_html_mail(
        subject=subject,
        template_name="emails/adoption_accepted_owner.html",
        context={
            "email_headline": "Adopter accepted",
            "email_subhead": f"{pet.name or 'Your pet'} now has an approved home.",
            "email_kicker": "PawPrint · Adoption",
            "pet_name": pet.name or "your pet",
            "applicant_name": applicant.display_name or applicant.email,
            "applicant_email": applicant.email,
            "cta_url": _app_url("/my-flyers/applications"),
            "cta_label": "Review applications",
            "footer_note": "PawPrint · pawprint.example — the adopter has been notified and will reach out to you.",
        },
        to=[owner.email],
    )
    return {"application_id": application_id, "status": "owner_acceptance_notified"}


@shared_task(name="apps.adoptions.tasks.notify_applicant_of_outcome", bind=True, max_retries=3)
def notify_applicant_of_outcome(self, application_id: str) -> dict:
    """Email the applicant when their application is accepted or rejected."""
    try:
        application = (
            AdoptionApplication.objects.select_related("flyer__pet", "applicant")  # type: ignore[attr-defined]
            .get(pk=application_id)
        )
    except AdoptionApplication.DoesNotExist:
        return {"application_id": application_id, "status": "missing"}

    applicant = application.applicant
    pet = application.flyer.pet
    if application.status == AdoptionApplication.Status.ACCEPTED:
        subject = f"Your adoption application for {pet.name or 'a pet'} was accepted!"
        send_html_mail(
            subject=subject,
            template_name="emails/adoption_accepted.html",
            context={
                "email_headline": "You're approved to adopt!",
                "email_subhead": f"The owner of {pet.name or 'the pet'} has accepted your application.",
                "email_kicker": "PawPrint · Adoption",
                "pet_name": pet.name or "the pet",
                "applicant_email": applicant.email,
                "cta_url": _app_url("/my-flyers/applications"),
                "cta_label": "View my applications",
                "footer_note": "PawPrint · pawprint.example — thank you for opening your home to a pet in need.",
            },
            to=[applicant.email],
        )
    else:
        subject = f"Update on your adoption application for {pet.name or 'a pet'}"
        send_html_mail(
            subject=subject,
            template_name="emails/adoption_update.html",
            context={
                "email_headline": "Application update",
                "email_subhead": (
                    f"Unfortunately, the adoption application for {pet.name or 'the pet'} "
                    f"has been accepted by another adopter."
                ),
                "email_kicker": "PawPrint · Adoption",
                "pet_name": pet.name or "the pet",
                "cta_url": _app_url("/pets"),
                "cta_label": "Browse adoptable pets",
                "footer_note": "PawPrint · pawprint.example — many other pets are still waiting for a home.",
            },
            to=[applicant.email],
        )
    return {"application_id": application_id, "status": "applicant_notified"}


@shared_task(name="apps.adoptions.tasks.send_owner_contact_email", bind=True, max_retries=3)
def send_owner_contact_email(self, application_id: str) -> dict:
    """Tell the applicant the owner wants to contact them (they converse via email)."""
    try:
        application = (
            AdoptionApplication.objects.select_related("flyer__pet", "applicant")  # type: ignore[attr-defined]
            .get(pk=application_id)
        )
    except AdoptionApplication.DoesNotExist:
        return {"application_id": application_id, "status": "missing"}

    applicant = application.applicant
    pet = application.flyer.pet
    subject = f"PawPrint: The owner of {pet.name or 'a pet'} would like to contact you"
    send_html_mail(
        subject=subject,
        template_name="emails/adoption_update.html",
        context={
            "email_headline": "The owner would like to contact you",
            "email_subhead": f"The owner of {pet.name or 'a pet'} would like to talk about your adoption application.",
            "email_kicker": "PawPrint · Adoption",
            "pet_name": pet.name or "a pet",
            "cta_url": _app_url("/my-flyers/applications"),
            "cta_label": "View applications",
            "footer_note": "PawPrint · pawprint.example — reply to this email to start the conversation.",
        },
        to=[applicant.email],
    )
    return {"application_id": application_id, "status": "contact_email_sent"}
