import { useEffect, useRef } from "react";
import type { ElementType } from "react";
import { Mail, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type DecisionKind = "accept" | "reject" | "contact";

export interface ApplicationDecisionDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  /** True while the mutation is in flight — both buttons lock, label changes. */
  confirming?: boolean;
  kind: DecisionKind;
  /** Name of the applicant, shown in bold inside the body copy. */
  applicantName: string;
  /** Name of the pet, shown in the title context. */
  petName?: string;
}

const kindConfig: Record<
  DecisionKind,
  {
    icon: ElementType;
    title: (petName?: string) => string;
    body: (applicantName: string) => React.ReactNode;
    confirmLabel: string;
    cancelLabel: string;
    confirmVariant: "sage" | "emergency" | "secondary";
    confirmPendingLabel: string;
  }
> = {
  accept: {
    icon: ShieldCheck,
    title: () => "Accept this application?",
    body: (applicantName) => (
      <>
        Accepting{" "}
        <strong style={{ color: "var(--color-ink)" }}>{applicantName}</strong>{" "}
        will approve their adoption application. Any other pending applications
        for this pet will be declined.
      </>
    ),
    confirmLabel: "Accept application",
    cancelLabel: "Keep as pending",
    confirmVariant: "sage",
    confirmPendingLabel: "Accepting…",
  },
  reject: {
    icon: X,
    title: () => "Reject this application?",
    body: (applicantName) => (
      <>
        Rejecting{" "}
        <strong style={{ color: "var(--color-ink)" }}>{applicantName}</strong>{" "}
        will decline their adoption application.
      </>
    ),
    confirmLabel: "Reject application",
    cancelLabel: "Keep as pending",
    confirmVariant: "emergency",
    confirmPendingLabel: "Declining…",
  },
  contact: {
    icon: Mail,
    title: () => "Contact this applicant?",
    body: (applicantName) => (
      <>
        <strong style={{ color: "var(--color-ink)" }}>{applicantName}</strong>{" "}
        will receive an email inviting them to get in touch.
      </>
    ),
    confirmLabel: "Send contact email",
    cancelLabel: "Cancel",
    confirmVariant: "secondary",
    confirmPendingLabel: "Sending…",
  },
};

export function ApplicationDecisionDialog({
  open,
  onClose,
  onConfirm,
  confirming = false,
  kind,
  applicantName,
  petName,
}: ApplicationDecisionDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const onConfirmRef = useRef(onConfirm);
  onCloseRef.current = onClose;
  onConfirmRef.current = onConfirm;

  const cfg = kindConfig[kind];
  const Icon = cfg.icon;

  useEffect(() => {
    if (!open) return;
    restoreRef.current = document.activeElement as HTMLElement | null;
    dialogRef.current?.querySelector<HTMLElement>("[data-cancel]")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCloseRef.current();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          "button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex='-1'])",
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      restoreRef.current?.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="application-decision__backdrop"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="application-decision-title"
        aria-describedby="application-decision-body"
        className="application-decision"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="application-decision__icon" aria-hidden="true">
          <Icon size={26} />
        </div>
        <h2 className="application-decision__title" id="application-decision-title">
          {cfg.title(petName)}
        </h2>
        <p className="application-decision__body" id="application-decision-body">
          {cfg.body(applicantName)}
        </p>
        <div className="application-decision__actions">
          <Button
            data-cancel
            variant="secondary"
            onClick={onClose}
            disabled={confirming}
          >
            {cfg.cancelLabel}
          </Button>
          <Button
            variant={cfg.confirmVariant}
            onClick={onConfirmRef.current}
            disabled={confirming}
          >
            {confirming ? cfg.confirmPendingLabel : cfg.confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

ApplicationDecisionDialog.displayName = "ApplicationDecisionDialog";
