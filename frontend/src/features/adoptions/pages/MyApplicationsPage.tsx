"My Applications — the adopter's adoption applications with status."

import { useAuth } from "@/stores/auth";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import { Link, useNavigate } from "react-router";
import { ApplicationStatusBadge } from "@/features/adoptions/components/ApplicationStatusBadge";
import type { AdoptionApplication } from "@/features/adoptions/api";

export type ApplicationList = {
  results: AdoptionApplication[];
  next: string | null;
  previous: string | null;
};

export function MyApplicationsPage() {
  const user = useAuth((s) => s.user);
  const query = useQuery({
    queryKey: ["adoptions", "mine"],
    queryFn: async () => {
      const { data } = await api.get<ApplicationList>("/adoptions/mine");
      return data.results;
    },
    // Refetch when the user returns to the tab so a rejection/acceptance
    // from the owner is reflected without a hard refresh.
    refetchOnWindowFocus: true,
  });

  const navigate = useNavigate();

  if (query.isLoading) {
    return (
      <section className="page-section">
        <div className="wrap"><p>Loading your applications…</p></div>
      </section>
    );
  }
  if (query.isError || !query.data) {
    return (
      <section className="page-section">
        <div className="wrap"><p>Could not load your applications.</p></div>
      </section>
    );
  }

  const applications = query.data;
  const hasApplied = user ? applications.length > 0 : false;

  return (
    <section className="page-section">
      <div className="wrap">
        <h1 className="t-h1">My Adoption Applications</h1>
        <p className="t-lead" style={{ marginBottom: 20 }}>
          Track your adoption applications. Each owner reviews independently — you can apply to
          multiple pets at the same time.
        </p>

        {applications.length === 0 ? (
          <div style={{ padding: 40, textAlign: "center", color: "var(--color-muted)" }}>
            <p>You haven&rsquo;t applied to any pets yet.</p>
            <p className="t-small" style={{ marginTop: 8 }}>
              Browse adoptable pets at <Link to="/flyers">the gallery</Link> and apply from a flyer&rsquo;s detail page.
            </p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {applications.map((app) => (
              <div
                key={app.id}
                className="card"
                style={{ border: "1px solid var(--color-line)", borderRadius: 8, padding: 16 }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
                  <div>
                    <h2 className="t-h2" style={{ margin: 0, marginBottom: 4 }}>
                      {app.flyer.pet.name || "Pet"}
                    </h2>
                    <p className="t-body" style={{ margin: 0, color: "var(--color-muted)" }}>
                      Application for adoption &middot; {new Date(app.created_at).toLocaleDateString()}
                    </p>
                    {app.applicant.display_name && (
                      <p className="t-body" style={{ marginTop: 4 }}>
                        <strong>Applied as:</strong> {app.applicant.display_name}
                      </p>
                    )}
                    {app.message && (
                      <p className="t-lead" style={{ marginTop: 8, fontStyle: "italic" }}>
                        "{app.message}"
                      </p>
                    )}
                  </div>
                  <ApplicationStatusBadge status={app.status} />
                </div>
                <div style={{ marginTop: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <span className="t-small" style={{ color: "var(--color-muted)" }}>
                    {app.home_type} &middot; {app.has_yard ? "Has yard" : "No yard"}
                  </span>
                  <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
                    <Button variant="secondary" onClick={() => navigate(`/flyers/${app.flyer.id}`)}>
                      View Flyer
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {!hasApplied && user && (
          <div style={{ marginTop: 24, padding: 24, background: "var(--color-ground)", borderRadius: 8 }}>
            <p className="t-body" style={{ margin: 0, marginBottom: 8 }}>
              Ready to apply? Browse adoptable pets and submit an application from any adoption flyer.
            </p>
            <Button variant="secondary" onClick={() => navigate("/flyers")}>
              Browse Adoptable Pets
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
