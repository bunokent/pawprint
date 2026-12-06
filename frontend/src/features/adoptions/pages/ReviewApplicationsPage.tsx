"Review Applications — owner reviews applications for their own adoption pets."

import { useState } from "react";
import { useAuth } from "@/stores/auth";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { api } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import { Link } from "react-router";
import { ApplicationStatusBadge } from "@/features/adoptions/components/ApplicationStatusBadge";
import { useContactApplicant, useDecideApplication } from "@/features/adoptions/api";

export type AdoptionApplication = {
  id: string;
  flyer_id: string;
  applicant: string;
  applicant_email: string;
  applicant_name: string;
  pet_name: string;
  full_name: string;
  phone: string;
  email: string;
  address: string;
  experience_with_pets: string;
  home_type: string;
  has_yard: boolean;
  message: string;
  status: "pending" | "accepted" | "rejected";
  created_at: string;
  updated_at: string;
};

export type ApplicationList = {
  results: AdoptionApplication[];
  next: string | null;
  previous: string | null;
};

export function ReviewApplicationsPage() {
  const user = useAuth((s) => s.user);
  const [searchParams] = useSearchParams();
  const filterFlyerId = searchParams.get("flyer");
  const query = useQuery({
    queryKey: ["adoptions", "review", filterFlyerId],
    queryFn: async () => {
      const search = new URLSearchParams();
      if (filterFlyerId) search.set("flyer", filterFlyerId);
      const { data } = await api.get<ApplicationList>(
        `/adoptions/review${search.toString() ? `?${search.toString()}` : ""}`
      );
      return data.results;
    },
  });

  // All hooks must run before any early return (React Rules of Hooks).
  const contactApplicant = useContactApplicant();
  const decideApplication = useDecideApplication();
  const [contacting, setContacting] = useState<string | null>(null);
  const [accepting, setAccepting] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [contactedId, setContactedId] = useState<string | null>(null);
  const [contactError, setContactError] = useState<string | null>(null);

  if (query.isLoading) {
    return (
      <section className="page-section">
        <div className="wrap"><p>Loading applications…</p></div>
      </section>
    );
  }
  if (query.isError || !query.data) {
    return (
      <section className="page-section">
        <div className="wrap"><p>Could not load applications.</p></div>
      </section>
    );
  }

  const applications = query.data as AdoptionApplication[];

  // When viewing one pet's applications, all results share the same pet.
  const petName =
    applications.length > 0
      ? applications[0].pet_name
      : filterFlyerId
        ? "this pet"
        : null;

  const handleAccept = async (id: string) => {
    setAccepting(id);
    try {
      await decideApplication.mutateAsync({ id, input: { status: "accepted" } });
    } catch (err: any) {
      setAccepting(null);
    }
  };
  const handleReject = async (id: string) => {
    setRejecting(id);
    try {
      await decideApplication.mutateAsync({ id, input: { status: "rejected" } });
    } catch (err: any) {
      setRejecting(null);
    }
  };
  const handleContact = async (id: string) => {
    setContactError(null);
    setContacting(id);
    try {
      await contactApplicant.mutateAsync(id);
      setContactedId(id);
    } catch (err: any) {
      setContactError(err.message || "Could not send contact email. Please try again.");
    } finally {
      setContacting(null);
    }
  };

  return (
    <section className="page-section">
      <div className="wrap">
        {petName ? (
          <div style={{ marginBottom: 20 }}>
            <h1 className="t-h1">Applications for {petName}</h1>
            <p className="t-lead" style={{ marginBottom: 8 }}>
              Review applications to adopt {petName}. Accept one adopter — the others are
              automatically rejected.
            </p>
            <Button variant="secondary" asChild style={{ marginTop: 8 }}>
              <Link to="/my-flyers/applications">View all your applications</Link>
            </Button>
          </div>
        ) : (
          <>
            <h1 className="t-h1">Adoption Applications</h1>
            <p className="t-lead" style={{ marginBottom: 20 }}>
              Review applications for your adoption pets. Accept one adopter per pet — the others
              are automatically rejected. You can also contact any applicant by email.
            </p>
          </>
        )}

        {applications.length === 0 ? (
          <div style={{ padding: 40, textAlign: "center", color: "var(--color-muted)" }}>
            <p>
              {petName ? `No applications for {petName} yet.` : "No adoption applications yet."}
            </p>
            {petName ? (
              <p className="t-small" style={{ marginTop: 8 }}>
                Applications for {petName} will appear here when someone applies to adopt this pet.
              </p>
            ) : (
              <p className="t-small" style={{ marginTop: 8 }}>
                Applications appear here when someone applies to adopt one of your pets.
              </p>
            )}
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {applications.map((app) => {
              const isOwner = user && app.applicant === user.id;
              const canDecide = app.status === "pending" && !isOwner;
              return (
                <div
                  key={app.id}
                  className="card"
                  style={{ border: "1px solid var(--color-line)", borderRadius: 8, padding: 16 }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
                    <div>
                      <h2 className="t-h2" style={{ margin: 0, marginBottom: 4 }}>
                        {app.pet_name || "Pet"}
                      </h2>
                      <p className="t-body" style={{ margin: 0, color: "var(--color-muted)" }}>
                        From{" "}
                        <strong>{app.applicant_name || app.applicant_email}</strong>
                        {app.full_name && (
                          <span> &mdash; {app.full_name}</span>
                        )}
                      </p>
                      {app.email && (
                        <p className="t-body" style={{ margin: 4, color: "var(--color-muted)" }}>
                          <a href={`mailto:${app.email}`} style={{ color: "var(--color-accent)", textDecoration: "none" }}>
                            {app.email}
                          </a>
                        </p>
                      )}
                      {app.phone && (
                        <p className="t-body" style={{ margin: 4, color: "var(--color-muted)" }}>
                          {app.phone}
                        </p>
                      )}
                      {app.address && (
                        <p className="t-body" style={{ margin: 4, color: "var(--color-muted)" }}>
                          {app.address}
                        </p>
                      )}
                      {app.experience_with_pets && (
                        <div style={{ marginTop: 8 }}>
                          <p className="t-label" style={{ marginBottom: 4 }}>Experience with pets</p>
                          <p className="t-lead" style={{ margin: 0, fontStyle: "italic" }}>
                            "{app.experience_with_pets}"
                          </p>
                        </div>
                      )}
                      {app.message && (
                        <div style={{ marginTop: 8 }}>
                          <p className="t-label" style={{ marginBottom: 4 }}>Message to you</p>
                          <p className="t-lead" style={{ margin: 0, fontStyle: "italic" }}>
                            "{app.message}"
                          </p>
                        </div>
                      )}
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-end" }}>
                      <ApplicationStatusBadge status={app.status} />
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <span className="t-small" style={{ color: "var(--color-muted)" }}>
                          {app.home_type} &middot; {app.has_yard ? "Yard" : "No yard"}
                        </span>
                        {canDecide && (
                          <Button
                            variant="sage"
                            onClick={() => handleAccept(app.id)}
                            disabled={accepting === app.id || accepting !== null}
                          >
                            {accepting === app.id ? "Adopting…" : "Accept"}
                          </Button>
                        )}
                        {canDecide && (
                          <Button variant="secondary" onClick={() => handleReject(app.id)} disabled={rejecting === app.id || rejecting !== null}>
                            {rejecting === app.id ? "Rejecting…" : "Reject"}
                          </Button>
                        )}
                        {!isOwner && contactedId !== app.id && (
                          <Button
                            variant="secondary"
                            onClick={() => handleContact(app.id)}
                            disabled={contacting === app.id || contacting !== null}
                          >
                            {contacting === app.id ? "Sending…" : "Contact"}
                          </Button>
                        )}
                        {contactedId === app.id && (
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                              padding: "4px 10px",
                              borderRadius: 20,
                              background: "var(--color-sage-light)",
                              color: "var(--color-sage-deep)",
                              fontSize: 12,
                              fontWeight: 600,
                              textTransform: "uppercase",
                              letterSpacing: "0.05em",
                            }}
                          >
                            ✓ Contacted
                          </span>
                        )}
                        {contactError && contacting === null && (
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                              padding: "4px 10px",
                              borderRadius: 20,
                              background: "var(--color-crimson-light)",
                              color: "var(--color-crimson-deep)",
                              fontSize: 12,
                              fontWeight: 600,
                              textTransform: "uppercase",
                              letterSpacing: "0.05em",
                            }}
                          >
                            ✕ {contactError}
                          </span>
                        )}
                        <Button variant="secondary" asChild>
                          <Link to={`/flyers/${app.flyer_id}`}>View Flyer</Link>
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
