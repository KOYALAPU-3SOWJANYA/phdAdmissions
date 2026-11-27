"""PDF generation with ReportLab: payment receipts, admission letters and application summaries."""

from datetime import datetime, timezone
from io import BytesIO
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import HRFlowable, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.core.config import settings
from app.core.constants import DOCUMENT_TYPES
from app.models import AdmissionDecision, Application, Payment

NAVY = colors.HexColor("#142B50")
GOLD = colors.HexColor("#D6A84B")

_styles = getSampleStyleSheet()
H1 = ParagraphStyle("h1", parent=_styles["Title"], textColor=NAVY, fontSize=17, spaceAfter=2)
SUB = ParagraphStyle("sub", parent=_styles["Normal"], alignment=1, textColor=colors.HexColor("#4B5563"), fontSize=9)
H2 = ParagraphStyle("h2", parent=_styles["Heading2"], textColor=NAVY, fontSize=12, spaceBefore=8, spaceAfter=4)
BODY = ParagraphStyle("body", parent=_styles["Normal"], fontSize=10, leading=14)


def _p(text: str | None, style: ParagraphStyle = BODY) -> Paragraph:
    return Paragraph(escape(str(text if text is not None else "-")), style)


def _header(title: str) -> list:
    return [
        Paragraph(escape(settings.UNIVERSITY_NAME), H1),
        Paragraph("Office of PhD Admissions", SUB),
        Spacer(1, 4),
        HRFlowable(width="100%", thickness=2, color=GOLD),
        Spacer(1, 8),
        Paragraph(f"<b>{escape(title)}</b>", ParagraphStyle("t", parent=H2, alignment=1, fontSize=14)),
        Spacer(1, 6),
    ]


def _kv_table(rows: list[tuple[str, str | None]]) -> Table:
    data = [[_p(k, ParagraphStyle("k", parent=BODY, textColor=colors.HexColor("#374151"))), _p(v)] for k, v in rows]
    t = Table(data, colWidths=[55 * mm, 115 * mm])
    t.setStyle(
        TableStyle(
            [
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#D1D5DB")),
                ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#F5F7FB")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    return t


def _footer_note() -> Paragraph:
    stamp = datetime.now(timezone.utc).strftime("%d %b %Y %H:%M UTC")
    return Paragraph(
        f"This is a computer generated document and does not require a signature. Generated on {stamp}.",
        ParagraphStyle("f", parent=BODY, fontSize=8, textColor=colors.HexColor("#6B7280")),
    )


def _build(story: list) -> bytes:
    buf = BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=20 * mm, rightMargin=20 * mm, topMargin=16 * mm, bottomMargin=16 * mm)
    doc.build(story)
    return buf.getvalue()


def _fmt_dt(value: datetime | None) -> str:
    return value.strftime("%d %b %Y, %I:%M %p") if value else "-"


def payment_receipt(payment: Payment, app: Application) -> bytes:
    user = app.applicant.user
    story = _header("Payment Receipt")
    story.append(
        _kv_table(
            [
                ("Receipt number", payment.receipt_number),
                ("Application number", app.application_number or "Assigned on submission"),
                ("Applicant name", user.full_name),
                ("Email", user.email),
                ("Programme", app.program.name if app.program else "-"),
                ("Purpose", payment.purpose.replace("_", " ").title()),
                ("Amount paid", f"INR {payment.amount:,.2f}"),
                ("Payment status", payment.status.upper()),
                ("Gateway", payment.provider.title()),
                ("Order ID", payment.order_id),
                ("Transaction ID", payment.provider_payment_id),
                ("Paid on", _fmt_dt(payment.paid_at)),
            ]
        )
    )
    story += [Spacer(1, 14), _footer_note()]
    return _build(story)


def admission_letter(decision: AdmissionDecision, app: Application) -> bytes:
    user = app.applicant.user
    program = app.program
    story = _header("Provisional Admission Letter" if decision.decision == "provisionally_selected" else "Admission Offer Letter")
    story.append(_p(f"Letter No: {decision.offer_letter_number}    Date: {datetime.now(timezone.utc).strftime('%d %B %Y')}"))
    story.append(Spacer(1, 10))
    story.append(_p(f"Dear {user.full_name},"))
    story.append(Spacer(1, 6))
    status_text = "provisionally selected" if decision.decision == "provisionally_selected" else "selected"
    story.append(
        _p(
            f"We are pleased to inform you that you have been {status_text} for admission to the "
            f"{program.name if program else 'PhD programme'} in the Department of "
            f"{program.department.name if program else '-'} for the academic year {app.cycle.academic_year}, "
            f"based on your application number {app.application_number}."
        )
    )
    story.append(Spacer(1, 8))
    rows: list[tuple[str, str | None]] = [
        ("Application number", app.application_number),
        ("Programme", program.name if program else "-"),
        ("Mode", (program.mode.replace("_", " ").title()) if program else "-"),
        ("Merit rank", str(decision.merit_rank) if decision.merit_rank else "-"),
        ("Admission fee", f"INR {program.admission_fee:,.2f}" if program else "-"),
    ]
    if app.allocated_supervisor:
        rows.append(("Research supervisor", f"{app.allocated_supervisor.name}, {app.allocated_supervisor.designation}"))
    story.append(_kv_table(rows))
    story.append(Paragraph("Admission instructions", H2))
    for line in [
        "Pay the prescribed admission fee through the applicant portal before the deadline announced by the admission office.",
        "Report to the department with original certificates for physical verification.",
        "Your enrollment number will be issued after the admission fee is verified.",
        "This offer is subject to verification of original documents and the university's PhD regulations.",
    ]:
        story.append(_p(f"• {line}"))
    if decision.remarks:
        story += [Spacer(1, 6), _p(f"Remarks: {decision.remarks}")]
    story += [Spacer(1, 22), _p("Dean, PhD Admissions"), _p(settings.UNIVERSITY_NAME), Spacer(1, 14), _footer_note()]
    return _build(story)


def application_summary(app: Application) -> bytes:
    a = app.applicant
    user = a.user
    story = _header("PhD Application Form")
    story.append(
        _kv_table(
            [
                ("Application number", app.application_number or "Draft"),
                ("Admission cycle", app.cycle.name),
                ("Programme", app.program.name if app.program else "-"),
                ("Status", app.status.replace("_", " ").title()),
                ("Submitted on", _fmt_dt(app.submitted_at)),
            ]
        )
    )
    story.append(Paragraph("Personal information", H2))
    story.append(
        _kv_table(
            [
                ("Full name", user.full_name),
                ("Email / Mobile", f"{user.email} / {user.mobile or '-'}"),
                ("Date of birth", a.date_of_birth.strftime("%d %b %Y") if a.date_of_birth else "-"),
                ("Gender / Category", f"{a.gender or '-'} / {a.category or '-'}"),
                ("Nationality", a.nationality),
                ("Father / Mother", f"{a.father_name or '-'} / {a.mother_name or '-'}"),
                ("Address", ", ".join(x for x in [a.address_line, a.city, a.state, a.pincode, a.country] if x)),
            ]
        )
    )
    if app.academic_records:
        story.append(Paragraph("Educational qualifications", H2))
        data = [["Level", "Degree", "Institution", "Year", "Score"]] + [
            [r.level.title(), r.degree, r.institution, str(r.year_of_passing), f"{r.score} {'%' if r.score_type == 'percentage' else 'CGPA'}"]
            for r in app.academic_records
        ]
        story.append(_grid(data, [25, 40, 65, 15, 25]))
    if app.research:
        story.append(Paragraph("Research details", H2))
        story.append(
            _kv_table(
                [
                    ("Research area", app.research.research_area),
                    ("Interests", app.research.research_interests),
                    ("Proposal title", app.research.proposal_title),
                ]
            )
        )
    if app.entrance_exams:
        story.append(Paragraph("Entrance examinations", H2))
        data = [["Exam", "Year", "Score", "Rank", "Exemption"]] + [
            [e.exam_name, str(e.exam_year), str(e.score or "-"), str(e.rank or "-"), "Yes" if e.exemption_claimed else "No"]
            for e in app.entrance_exams
        ]
        story.append(_grid(data, [45, 20, 30, 30, 45]))
    docs = [d for d in app.documents if d.is_current]
    if docs:
        story.append(Paragraph("Uploaded documents", H2))
        data = [["Document", "File", "Status"]] + [
            [DOCUMENT_TYPES.get(d.doc_type, d.doc_type), d.original_filename, d.status.replace("_", " ").title()] for d in docs
        ]
        story.append(_grid(data, [70, 70, 30]))
    story += [Spacer(1, 12), _p("Declaration: I hereby declare that the information furnished above is true to the best of my knowledge.")]
    story += [Spacer(1, 10), _footer_note()]
    return _build(story)


def _grid(data: list[list[str]], widths_mm: list[int]) -> Table:
    t = Table([[_p(c) for c in row] for row in data], colWidths=[w * mm for w in widths_mm], repeatRows=1)
    t.setStyle(
        TableStyle(
            [
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#D1D5DB")),
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#E8EDF7")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )
    return t
