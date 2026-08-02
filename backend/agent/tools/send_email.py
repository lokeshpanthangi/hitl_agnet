import os
import smtplib
from email.message import EmailMessage

from dotenv import load_dotenv
from langchain_core.tools import tool

load_dotenv()


@tool
def send_email(to: str, subject: str, body: str) -> str:
    """Send an email to a recipient. CRITICAL — gated by human approval before it runs."""
    host = os.environ.get("SMTP_HOST", "")
    port = int(os.environ.get("SMTP_PORT", "465"))
    user = os.environ.get("SMTP_USER", "")
    password = os.environ.get("SMTP_PASS", "")
    sender = os.environ.get("SMTP_FROM", user)

    missing = [n for n, v in [
        ("SMTP_HOST", host),
        ("SMTP_USER", user),
        ("SMTP_PASS", password),
        ("SMTP_FROM", sender),
    ] if not v]
    if missing:
        return f"Email not sent: missing env {', '.join(missing)}"

    msg = EmailMessage()
    msg["From"] = sender
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(body)

    try:
        if port == 465:
            with smtplib.SMTP_SSL(host, port, timeout=30) as smtp:
                smtp.login(user, password)
                smtp.send_message(msg)
        else:
            with smtplib.SMTP(host, port, timeout=30) as smtp:
                smtp.starttls()
                smtp.login(user, password)
                smtp.send_message(msg)
    except Exception as e:
        return f"Email failed: {e}"

    return f"Email sent to {to} | subject: {subject!r}"
