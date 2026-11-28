
import logging
import smtplib
import ssl

import httpx
from email.message import EmailMessage

from app.core.config import settings

logger = logging.getLogger("phd.email")


def send_email(to: str, subject: str, body: str) -> bool:
    """Send email using Resend API or SMTP."""

    if not to or "@" not in to:
        logger.error("Invalid recipient email address")
        return False

    # Option 1: Resend HTTPS API (recommended for Render)
    if settings.RESEND_API_KEY:
        payload = {
            "from": settings.RESEND_FROM_EMAIL,
            "to": [to],
            "subject": subject,
            "text": body,
        }

        headers = {
            "Authorization": f"Bearer {settings.RESEND_API_KEY}",
            "Content-Type": "application/json",
        }

        try:
            response = httpx.post(
                "https://api.resend.com/emails",
                json=payload,
                headers=headers,
                timeout=20,
            )
            response.raise_for_status()

            logger.info("Email accepted by Resend for %s", to)
            return True

        except httpx.HTTPStatusError as exc:
            logger.error(
                "Resend API error: status=%s response=%s",
                exc.response.status_code,
                exc.response.text,
            )
            return False

        except httpx.RequestError:
            logger.exception("Could not connect to Resend")
            return False

    # Option 2: Gmail SMTP (use locally, not on Render Free)
    if settings.SMTP_HOST:
        if settings.SMTP_USER and not settings.SMTP_PASSWORD:
            logger.error("SMTP password is missing")
            return False

        msg = EmailMessage()
        msg["From"] = settings.SMTP_FROM or settings.SMTP_USER
        msg["To"] = to
        msg["Subject"] = subject
        msg.set_content(body)

        try:
            with smtplib.SMTP(
                settings.SMTP_HOST,
                settings.SMTP_PORT,
                timeout=20,
            ) as smtp:
                smtp.ehlo()

                if settings.SMTP_TLS:
                    context = ssl.create_default_context()
                    smtp.starttls(context=context)
                    smtp.ehlo()

                if settings.SMTP_USER:
                    smtp.login(
                        settings.SMTP_USER,
                        settings.SMTP_PASSWORD,
                    )

                smtp.send_message(msg)

            logger.info("Email submitted to SMTP server for %s", to)
            return True

        except (smtplib.SMTPException, OSError):
            logger.exception("SMTP email sending failed for %s", to)
            return False

        except Exception:
            logger.exception("Unexpected SMTP error for %s", to)
            return False

    # Development fallback
    if settings.ENVIRONMENT.lower() == "development":
        logger.warning(
            "EMAIL (dev console) to=%s subject=%s\n%s",
            to,
            subject,
            body,
        )
        return True

    logger.error("No email provider is configured")
    return False
