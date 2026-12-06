"""Adoption application URL routes."""

from django.urls import path

from .views import (
    AdoptionApplicationActionView,
    AdoptionApplicationContactView,
    AdoptionApplicationCreateView,
    AdoptionApplicationReviewListView,
    MyAdoptionApplicationsView,
)

urlpatterns = [
    # Adopter applies to adopt a pet from an outreach flyer.
    path("", AdoptionApplicationCreateView.as_view(), name="adoption-application-create"),
    # The authenticated adopter's own applications.
    path("mine", MyAdoptionApplicationsView.as_view(), name="adoption-application-mine"),
    path("mine/", MyAdoptionApplicationsView.as_view(), name="adoption-application-mine-slash"),
    # Owner reviews applications for their own outreach flyers (?flyer=<id> optional).
    path("review", AdoptionApplicationReviewListView.as_view(), name="adoption-application-review"),
    path("review/", AdoptionApplicationReviewListView.as_view(), name="adoption-application-review-slash"),
    # Owner accepts/rejects one application.
    path(
        "review/<uuid:pk>/action",
        AdoptionApplicationActionView.as_view(),
        name="adoption-application-action",
    ),
    path(
        "review/<uuid:pk>/action/",
        AdoptionApplicationActionView.as_view(),
        name="adoption-application-action-slash",
    ),
    # Owner contacts an applicant by email.
    path(
        "review/<uuid:pk>/contact",
        AdoptionApplicationContactView.as_view(),
        name="adoption-application-contact",
    ),
    path(
        "review/<uuid:pk>/contact/",
        AdoptionApplicationContactView.as_view(),
        name="adoption-application-contact-slash",
    ),
]
