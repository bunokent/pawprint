"""HTML email helpers for PawPrint.

Renders the shared ``emails/base.html`` layout (celebratory header banner, clear
body, CTA button, warm footer) and sends both an HTML part and a plain-text
fallback so every mail client gets something readable.
"""

from __future__ import annotations

import re

from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.template.loader import render_to_string
from django.utils.html import strip_tags


def _plain_text(html: str) -> str:
    """Crude HTML -> plain text for the fallback part."""
    text = strip_tags(html)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def send_html_mail(
    *,
    subject: str,
    template_name: str,
    context: dict,
    to: list[str],
    from_email: str | None = None,
    reply_to: list[str] | None = None,
) -> int:
    """Send a templated HTML email with a plain-text alternative.

    ``context`` is merged with the standard email layout variables
    (``email_headline``, ``email_subhead``, ``email_kicker``, ``cta_url``,
    ``cta_label``, ``footer_note``). Templates extend ``emails/base.html`` and
    fill the ``content`` block.
    """
    from_email = from_email or getattr(settings, "DEFAULT_FROM_EMAIL", None)
    if not from_email:
        raise ValueError("DEFAULT_FROM_EMAIL is not configured")

    layout_ctx = {
        "email_headline": context.pop("email_headline", "PawPrint"),
        "email_subhead": context.pop("email_subhead", ""),
        "email_kicker": context.pop("email_kicker", "PawPrint"),
        "cta_url": context.pop("cta_url", None),
        "cta_label": context.pop("cta_label", None),
        "footer_note": context.pop("footer_note", None),
    }
    layout_ctx.update(context)

    html = render_to_string(template_name, layout_ctx)
    text = _plain_text(html)

    msg = EmailMultiAlternatives(
        subject=subject,
        body=text,
        from_email=from_email,
        to=to,
        reply_to=reply_to,
    )
    msg.attach_alternative(html, "text/html")
    return msg.send(fail_silently=False)
