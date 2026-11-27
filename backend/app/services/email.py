
import logging
import smtplib
import ssl

from email.message import EmailMessage

from app.core.config import settings


logger = logging.getLogger("phd.email")


def send_email(to: str, subject: str, body: str) -> bool:
    """
    Send an email using Gmail SMTP.

    If SMTP is not configured, print the email
    to the backend terminal in development mode.
    """

    # Validate recipient
    if not to or "@" not in to:
        logger.error("Invalid recipient email address")
        return False

    # Development fallback
    if not settings.SMTP_HOST:
        if settings.ENVIRONMENT.lower() != "development":
            logger.error("SMTP is not configured")
            return False

        logger.warning(
            "EMAIL (dev console) to=%s subject=%s\n%s",
            to,
            subject,
            body
        )
        return True

    # Validate SMTP configuration
    if settings.SMTP_USER and not settings.SMTP_PASSWORD:
        logger.error("SMTP password is missing")
        return False

    # Create email message
    msg = EmailMessage()
    msg["From"] = settings.SMTP_FROM or settings.SMTP_USER
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(body)

    try:
        # Connect to SMTP server
        with smtplib.SMTP(
            settings.SMTP_HOST,
            settings.SMTP_PORT,
            timeout=20
        ) as smtp:

            smtp.ehlo()

            # Enable TLS encryption
            if settings.SMTP_TLS:
                context = ssl.create_default_context()
                smtp.starttls(context=context)
                smtp.ehlo()

            # Authenticate with Gmail
            if settings.SMTP_USER:
                smtp.login(
                    settings.SMTP_USER,
                    settings.SMTP_PASSWORD
                )

            # Send to the applicant's email address
            smtp.send_message(msg)

        logger.info(
            "Email successfully submitted to SMTP server: %s",
            to
        )

        return True

    except smtplib.SMTPAuthenticationError:
        logger.exception(
            "Gmail SMTP authentication failed. Check SMTP credentials."
        )
        return False

    except smtplib.SMTPRecipientsRefused:
        logger.exception(
            "SMTP server refused the recipient: %s",
            to
        )
        return False

    except (smtplib.SMTPException, OSError):
        logger.exception(
            "Failed to send email to: %s",
            to
        )
        return False

    except Exception:
        logger.exception(
            "Unexpected error while sending email to: %s",
            to
        )
        return False
