import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Send } from "lucide-react";
import { useApplyToAdopt } from "@/features/adoptions/api";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ErrorBox, Skeleton } from "@/components/ui/feedback";
import { FieldShell } from "@/components/ui/field";
import { ApiError } from "@/lib/api/client";
import { useAuth } from "@/stores/auth";

type HomeType = "house" | "apartment" | "condo" | "other";

interface FormData {
  full_name: string;
  email: string;
  phone: string;
  home_type: HomeType;
  has_yard: boolean;
  experience_with_pets: string;
  other_pets: boolean;
  children_in_home: boolean;
  message: string;
}

export interface ApplyFormProps {
  open?: boolean;
  onClose?: () => void;
}

export function ApplyForm({ open = true, onClose }: ApplyFormProps) {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { user, checked } = useAuth();
  const [data, setData] = useState<FormData>({
    full_name: user?.display_name || "",
    email: user?.email || "",
    phone: "",
    home_type: "house",
    has_yard: false,
    experience_with_pets: "",
    other_pets: false,
    children_in_home: false,
    message: "",
  });
  const [error, setError] = useState<string | null>(null);
  const applyToAdopt = useApplyToAdopt();

  if (checked && !user) {
    return null;
  }

  const handleClose = () => {
    onClose?.();
    navigate(-1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!id) return;
    try {
      await applyToAdopt.mutateAsync({
        flyer_id: id,
        message: data.message.trim() || undefined,
        home_type: data.home_type,
        has_yard: data.has_yard,
        experience_with_pets: data.experience_with_pets.trim() || undefined,
        other_pets: data.other_pets,
        children_in_home: data.children_in_home,
      });
      handleClose();
      navigate("/my-flyers/applications");
    } catch (err: any) {
      // Surface the backend error with status code for debugging.
      const status = err.response?.status;
      const message =
        err instanceof ApiError ? err.message : "Could not submit your application.";
      setError(status ? `${message} (HTTP ${status})` : message);
    }
  };

  if (!open) return null;

  const homeTypeOptions: { value: HomeType; label: string }[] = [
    { value: "house", label: "House" },
    { value: "apartment", label: "Apartment" },
    { value: "condo", label: "Condo" },
    { value: "other", label: "Other" },
  ];

  return (
    <Modal
      open={true}
      onClose={handleClose}
      title="Apply to Adopt"
    >
      {applyToAdopt.isPending ? (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, padding: 20 }}>
          <Skeleton style={{ width: 32, height: 32, borderRadius: 999 }} />
          <p style={{ fontSize: 14, color: "var(--color-ink)", fontWeight: 600, margin: 0 }}>
            Submitting your application…
          </p>
        </div>
      ) : (
        <>
          <p className="t-body" style={{ marginBottom: 20 }}>
            Tell the pet owner a little about yourself and why you'd like to adopt this pet.
          </p>
          {error && (
            <ErrorBox message={error}>
              <Button variant="secondary" onClick={() => setError(null)} style={{ marginTop: 8 }}>
                Dismiss
              </Button>
            </ErrorBox>
          )}
          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <FieldShell label="Full name">
              <input
                className="t-body"
                style={{
                  width: "100%",
                  padding: 10,
                  border: "1px solid var(--color-line)",
                  borderRadius: 8,
                  fontFamily: "inherit",
                  fontSize: 14,
                }}
                value={data.full_name}
                onChange={(e) => setData({ ...data, full_name: e.target.value })}
                placeholder="Roselle F."
              />
            </FieldShell>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <FieldShell label="Email">
                <input
                  className="t-body"
                  type="email"
                  style={{
                    width: "100%",
                    padding: 10,
                    border: "1px solid var(--color-line)",
                    borderRadius: 8,
                    fontFamily: "inherit",
                    fontSize: 14,
                  }}
                  value={data.email}
                  onChange={(e) => setData({ ...data, email: e.target.value })}
                />
              </FieldShell>
              <FieldShell label="Phone">
                <input
                  className="t-body"
                  type="tel"
                  style={{
                    width: "100%",
                    padding: 10,
                    border: "1px solid var(--color-line)",
                    borderRadius: 8,
                    fontFamily: "inherit",
                    fontSize: 14,
                  }}
                  value={data.phone}
                  onChange={(e) => setData({ ...data, phone: e.target.value })}
                  placeholder="0917 123 4567"
                />
              </FieldShell>
            </div>
            <FieldShell label="Type of home">
              <select
                className="t-body"
                style={{
                  width: "100%",
                  padding: 10,
                  border: "1px solid var(--color-line)",
                  borderRadius: 8,
                  fontFamily: "inherit",
                  fontSize: 14,
                }}
                value={data.home_type}
                onChange={(e) => setData({ ...data, home_type: e.target.value as HomeType })}
              >
                {homeTypeOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </FieldShell>
            <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={data.has_yard}
                  onChange={(e) => setData({ ...data, has_yard: e.target.checked })}
                  style={{ width: 18, height: 18, cursor: "pointer" }}
                />
                <span style={{ fontSize: 14, color: "var(--color-ink)", marginLeft: 6 }}>
                  Home has a yard
                </span>
              </label>
            </div>
            <FieldShell label="Experience with pets">
              <textarea
                className="t-body"
                style={{
                  width: "100%",
                  minHeight: 80,
                  padding: 10,
                  border: "1px solid var(--color-line)",
                  borderRadius: 8,
                  fontFamily: "inherit",
                  fontSize: 14,
                  resize: "vertical",
                }}
                value={data.experience_with_pets}
                onChange={(e) => setData({ ...data, experience_with_pets: e.target.value })}
                placeholder="e.g. I've had dogs and cats for 10+ years…"
              />
            </FieldShell>
            <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={data.other_pets}
                  onChange={(e) => setData({ ...data, other_pets: e.target.checked })}
                  style={{ width: 18, height: 18, cursor: "pointer" }}
                />
                <span style={{ fontSize: 14, color: "var(--color-ink)" }}>
                  Other pets in the home
                </span>
              </label>
            </div>
            <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={data.children_in_home}
                  onChange={(e) => setData({ ...data, children_in_home: e.target.checked })}
                  style={{ width: 18, height: 18, cursor: "pointer" }}
                />
                <span style={{ fontSize: 14, color: "var(--color-ink)" }}>
                  Children in the home
                </span>
              </label>
            </div>
            <FieldShell label="Message to the owner (optional)">
              <textarea
                className="t-body"
                style={{
                  width: "100%",
                  minHeight: 100,
                  padding: 10,
                  border: "1px solid var(--color-line)",
                  borderRadius: 8,
                  fontFamily: "inherit",
                  fontSize: 14,
                  resize: "vertical",
                }}
                value={data.message}
                onChange={(e) => setData({ ...data, message: e.target.value })}
                placeholder="e.g. I have a fenced yard and lots of experience with dogs…"
              />
            </FieldShell>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <Button variant="secondary" type="button" onClick={() => navigate(-1)} disabled={applyToAdopt.isPending}>
                Cancel
              </Button>
              <Button type="submit" disabled={applyToAdopt.isPending}>
                <Send size={14} aria-hidden="true" />
                Submit Application
              </Button>
            </div>
          </form>
        </>
      )}
    </Modal>
  );
}
