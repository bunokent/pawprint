import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router";
import { Mail } from "lucide-react";
import {
  reviewApplicationsQuery,
  type AdoptionApplication,
  adoptionsKeys,
  useDecideApplication,
  useContactApplicant,
} from "@/features/adoptions/api";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorBox, Skeleton } from "@/components/ui/feedback";
import { ApplicationStatusBadge } from "@/features/adoptions/components/ApplicationStatusBadge";
import { ApplicationDecisionDialog } from "@/features/adoptions/components/ApplicationDecisionDialog";
import { useAuth } from "@/stores/auth";
import { formatDate } from "@/lib/utils";
import { petDisplayName } from "@/lib/utils";

type ActionKind = "accept" | "reject" | "contact";

type PendingAction = {
  kind: ActionKind;
  applicationId: string;
  applicantName: string;
  petName: string;
};

export function ReviewApplicationsPage() {
  const [searchParams] = useSearchParams();
  const filterFlyerId = searchParams.get("flyer");
  const { user, checked } = useAuth();
  const query = useQuery(reviewApplicationsQuery(filterFlyerId || undefined));
  const qc = useQueryClient();

  const [selected, setSelected] = useState<PendingAction | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const navigate = useNavigate();

  const decide = useDecideApplication();
  const contact = useContactApplicant();

  if (checked && !user) {
    // Require authentication to review applications — send to login, then back here.
    navigate(`/auth/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    return null;
  }

  const applications: AdoptionApplication[] = query.data ?? [];

  const openDialog = (kind: ActionKind, application: AdoptionApplication) => {
    setActionError(null);
    setSelected({
      kind,
      applicationId: application.id,
      applicantName:
        application.applicant.display_name || application.applicant.email,
      petName: petDisplayName(application.flyer.pet, application.flyer.mode),
    });
  };

  const confirmDialog = () => {
    if (!selected) return;
    if (selected.kind === "contact") {
      void contact.mutateAsync(selected.applicationId).then(() => {
        setSelected(null);
        void qc.invalidateQueries({ queryKey: adoptionsKeys.review() });
      });
      return;
    }
    const status = selected.kind === "accept" ? "accepted" : "rejected";
    void decide
      .mutateAsync({ id: selected.applicationId, input: { status } })
      .then(() => {
        setSelected(null);
        void qc.invalidateQueries({ queryKey: adoptionsKeys.review() });
      })
      .catch(() => {
        setActionError("Could not update the application. Please try again.");
      });
  };

  return (
    <section className="page-section">
      <div className="wrap">
        <div className="section-head">
          {filterFlyerId ? (
            <div style={{ marginBottom: 20 }}>
              <h1 className="t-h1" data-enter>
                Applications for this pet
              </h1>
              <p className="t-lead" style={{ marginBottom: 8 }}>
                Review applications to adopt this pet. Accept one adopter — the
                others are automatically declined.
              </p>
              <Button variant="secondary" style={{ marginTop: 8 }} onClick={() => navigate("/my-flyers/applications")}>
                View all your applications
              </Button>
            </div>
          ) : (
            <>
              <h1 className="t-h1" data-enter>
                Adoption applications
              </h1>
              <p className="t-lead" style={{ marginBottom: 20 }}>
                Review applications for your adoption pets. Accept one adopter per
                pet — the others are automatically rejected. You can also contact
                any applicant by email.
              </p>
            </>
          )}
        </div>

        {query.isLoading && (
          <div className="application-grid" aria-label="Loading applications">
            {Array.from({ length: 3 }).map((_, i) => (
              <ApplicationSkeleton key={i} />
            ))}
          </div>
        )}

        {query.isError && (
          <ErrorBox message="Could not load applications. Please try again.">
            <Button variant="secondary" onClick={() => void query.refetch()}>
              Try again
            </Button>
          </ErrorBox>
        )}

        {!query.isLoading && !query.isError && applications.length === 0 && (
          <EmptyState title="No adoption applications yet">
            <p className="applications-empty__copy">
              {filterFlyerId
                ? "No applications for this pet yet. You may have applications on a different flyer."
                : "Applications appear here when someone applies to adopt one of your pets."}
            </p>
            {filterFlyerId ? (
              <>
                <p className="t-small" style={{ marginTop: 8 }}>
                  Applications for this pet will appear here when someone applies to adopt this pet.
                </p>
                <Button variant="secondary" style={{ marginTop: 12 }} onClick={() => navigate("/my-flyers/applications")}>
                  View all your applications
                </Button>
              </>
            ) : (
              <p className="t-small" style={{ marginTop: 8 }}>
                Applications appear here when someone applies to adopt one of your pets.
              </p>
            )}
            <Button variant="secondary" onClick={() => navigate("/flyers")}>
              Browse flyers
            </Button>
          </EmptyState>
        )}

        {actionError && (
          <div className="application-action-error">
            <ErrorBox message={actionError}>
              <Button variant="secondary" onClick={() => setActionError(null)}>
                Dismiss
              </Button>
            </ErrorBox>
          </div>
        )}

        {applications.length > 0 && (
          <div className="application-grid">
            {applications.map((application) => (
              <ApplicationCard
                key={application.id}
                application={application}
                busy={
                  decide.isPending ||
                  contact.isPending ||
                  (selected?.applicationId === application.id &&
                    selected.kind !== "contact")
                }
                decideIsPending={decide.isPending}
                selectedId={selected?.applicationId ?? null}
                onAccept={() => openDialog("accept", application)}
                onReject={() => openDialog("reject", application)}
                onContact={() => openDialog("contact", application)}
              />
            ))}
          </div>
        )}

        {selected && (
          <ApplicationDecisionDialog
            open
            onClose={() => setSelected(null)}
            confirming={
              (selected.kind === "accept" || selected.kind === "reject") &&
              decide.isPending
            }
            kind={selected.kind}
            applicantName={selected.applicantName}
            petName={selected.petName}
            onConfirm={confirmDialog}
          />
        )}
      </div>
    </section>
  );
}

type ApplicationStatus = "pending" | "accepted" | "rejected";

interface ApplicationCardProps {
  application: AdoptionApplication;
  busy: boolean;
  decideIsPending: boolean;
  selectedId: string | null;
  onAccept: () => void;
  onReject: () => void;
  onContact: () => void;
}

function ApplicationCard({
  application,
  busy,
  decideIsPending,
  selectedId,
  onAccept,
  onReject,
  onContact,
}: ApplicationCardProps) {
  const pet = application.flyer.pet;
  const displayName = petDisplayName(pet, application.flyer.mode);
  const applicantName = application.applicant.display_name || application.applicant.email;
  const canDecide = application.status === "pending";

  return (
    <article
      className="card application-card"
      data-status={application.status}
      aria-label={`Application by ${applicantName} for ${displayName}`}
    >
      <div className="application-card__body">
        <div className="application-card__info">
          <div className="application-card__badges">
            <ApplicationStatusBadge status={application.status as ApplicationStatus} />
          </div>
          <h3 className="t-h3 application-card__pet">{displayName}</h3>
          <p className="t-small application-card__species">
            {pet.species}{pet.breed ? ` · ${pet.breed}` : ""}{pet.color ? ` · ${pet.color}` : ""}
          </p>
          <div className="application-card__applicant">
            <Mail size={14} className="application-card__applicant-icon" aria-hidden="true" />
            <span className="application-card__applicant-name">{applicantName}</span>
            <span className="application-card__applicant-separator">·</span>
            <span className="application-card__applicant-email">
              {application.applicant.email}
            </span>
          </div>
          {application.message && (
            <p className="t-small application-card__message">
              “{application.message}”
            </p>
          )}
          <p className="t-small application-card__date">
            <Mail size={12} className="application-card__date-icon" aria-hidden="true" />
            Applied {formatDate(application.created_at)}
          </p>
        </div>
        <div className="application-card__meta">
          <div className="application-card__actions no-print">
            {canDecide && (
              <>
                <Button variant="sage" disabled={busy} onClick={onAccept}>
                  {decideIsPending && selectedId === application.id
                    ? "Accepting…"
                    : "Accept"}
                </Button>
                <Button variant="emergency" disabled={busy} onClick={onReject}>
                  {decideIsPending && selectedId === application.id
                    ? "Declining…"
                    : "Decline"}
                </Button>
              </>
            )}
            {!canDecide && (
              <Button variant="secondary" disabled>
                {application.status === "accepted" ? "Accepted" : "Declined"}
              </Button>
            )}
            <Button
              variant="secondary"
              disabled={busy || !canDecide}
              onClick={onContact}
            >
              <Mail size={14} aria-hidden="true" />
              Contact applicant
            </Button>
          </div>
        </div>
      </div>
    </article>
  );
}

function ApplicationSkeleton() {
  return (
    <article className="card application-card application-card--skeleton" aria-hidden="true">
      <div className="application-card__photo">
        <Skeleton style={{ width: "100%", height: "100%" }} />
      </div>
      <div className="application-card__body">
        <Skeleton style={{ width: "40%", height: 22, borderRadius: 999 }} />
        <Skeleton style={{ width: "60%", height: 22 }} />
        <Skeleton style={{ width: "70%", height: 14 }} />
        <Skeleton style={{ width: "100%", height: 14 }} />
        <div className="application-card__details">
          <div className="application-card__details-inner">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="application-card__detail">
                <Skeleton style={{ width: "100%", height: 10, borderRadius: 4 }} />
                <Skeleton style={{ width: "80%", height: 14, borderRadius: 4 }} />
              </div>
            ))}
          </div>
        </div>
        <Skeleton style={{ width: "100%", height: 14 }} />
        <div className="application-card__actions">
          <Skeleton style={{ width: "100%", height: 44, borderRadius: 999 }} />
          <Skeleton style={{ width: "100%", height: 44, borderRadius: 999 }} />
        </div>
      </div>
    </article>
  );
}
