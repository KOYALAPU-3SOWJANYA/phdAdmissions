"""End to end test of the complete admission lifecycle, from registration to enrollment."""

import re
from datetime import datetime, timedelta, timezone

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 200
PDF = b"%PDF-1.4\n%test document\n" + b"0" * 200

STATE: dict = {}


def latest_otp(outbox, email):
    for mail in reversed(outbox):
        if mail["to"] == email:
            m = re.search(r"\b(\d{6})\b", mail["body"])
            if m:
                return m.group(1)
    raise AssertionError("OTP mail not found")


def login(client, email, password):
    r = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_health(client):
    assert client.get("/api/health").json()["status"] == "ok"


def test_public_overview(client):
    data = client.get("/api/v1/public/overview").json()
    assert data["cycle"]["academic_year"] == "2026-27"
    assert data["is_open"] is True
    assert len(data["programs"]) == 12
    assert data["announcements"]


def test_register_validation(client):
    r = client.post(
        "/api/v1/auth/register",
        json={"full_name": "Test", "email": "bad", "mobile": "12", "password": "weak", "confirm_password": "x"},
    )
    assert r.status_code == 422
    assert r.json()["errors"]


def test_register_verify_login(client, outbox):
    email = "meghana.applicant@example.com"
    r = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Sai Meghana",
            "email": email,
            "mobile": "9876543210",
            "password": "Strong@123",
            "confirm_password": "Strong@123",
        },
    )
    assert r.status_code == 201, r.text
    # cannot log in before verification
    r = client.post("/api/v1/auth/login", json={"email": email, "password": "Strong@123"})
    assert r.status_code == 403 and r.json()["detail"] == "EMAIL_NOT_VERIFIED"
    # wrong OTP
    assert client.post("/api/v1/auth/verify-email", json={"email": email, "code": "000000"}).status_code in (400,)
    code = latest_otp(outbox, email)
    assert client.post("/api/v1/auth/verify-email", json={"email": email, "code": code}).status_code == 200
    STATE["applicant"] = login(client, email, "Strong@123")
    me = client.get("/api/v1/auth/me", headers=STATE["applicant"]).json()
    assert me["role"] == "applicant" and me["is_verified"]
    # duplicate registration
    r = client.post(
        "/api/v1/auth/register",
        json={"full_name": "Sai Meghana", "email": email, "mobile": "9876543210", "password": "Strong@123", "confirm_password": "Strong@123"},
    )
    assert r.status_code == 409


def test_refresh_cookie(client):
    r = client.post("/api/v1/auth/refresh")
    assert r.status_code == 200
    assert r.json()["user"]["email"] == "meghana.applicant@example.com"


def test_fill_application(client):
    h = STATE["applicant"]
    assert client.get("/api/v1/applicant/application", headers=h).json() is None
    r = client.post("/api/v1/applicant/application", headers=h)
    assert r.status_code == 201
    programs = client.get("/api/v1/public/overview").json()["programs"]
    program = next(p for p in programs if p["code"] == "PHD-CSE-FT")
    STATE["program_id"] = program["id"]

    r = client.put(
        "/api/v1/applicant/application/personal",
        headers=h,
        json={
            "program_id": program["id"],
            "date_of_birth": "2000-05-18",
            "gender": "Female",
            "nationality": "Indian",
            "category": "General",
            "is_pwd": False,
            "father_name": "A. Rao",
            "mother_name": "B. Rao",
            "id_proof_type": "Aadhaar",
            "id_proof_last4": "1234",
        },
    )
    assert r.status_code == 200, r.text
    assert r.json()["application_fee"] == "1500.00"

    r = client.put(
        "/api/v1/applicant/application/contact",
        headers=h,
        json={"address_line": "12 Beach Road", "city": "Visakhapatnam", "state": "Andhra Pradesh", "pincode": "530001", "country": "India"},
    )
    assert r.status_code == 200, r.text

    r = client.put(
        "/api/v1/applicant/application/academics",
        headers=h,
        json={
            "records": [
                {"level": "bachelors", "degree": "B.Tech", "specialization": "CSE", "institution": "SRM University AP", "year_of_passing": 2022, "score": 8.5, "score_type": "cgpa"},
                {"level": "masters", "degree": "M.Tech", "specialization": "AI", "institution": "IIT Hyderabad", "year_of_passing": 2024, "score": 82, "score_type": "percentage"},
            ]
        },
    )
    assert r.status_code == 200, r.text

    sups = client.get("/api/v1/public/supervisors", params={"department_id": program["department_id"]}).json()
    STATE["supervisor_ids"] = [s["id"] for s in sups]
    r = client.put(
        "/api/v1/applicant/application/research",
        headers=h,
        json={
            "research_area": "Natural Language Processing",
            "research_interests": "Low resource language modelling for Telugu and code mixed text.",
            "proposal_title": "Efficient language models for Telugu",
            "proposal_abstract": "This proposal studies data efficient pretraining for Telugu.",
            "supervisor_preferences": STATE["supervisor_ids"][:2],
        },
    )
    assert r.status_code == 200, r.text
    assert len(r.json()["preferences"]) == 2

    r = client.put(
        "/api/v1/applicant/application/exams",
        headers=h,
        json={"exams": [{"exam_name": "GATE", "roll_number": "CS24S1", "exam_year": 2024, "score": 712, "max_score": 1000, "rank": 900}]},
    )
    assert r.status_code == 200, r.text
    r = client.put("/api/v1/applicant/application/employment", headers=h, json={"employments": []})
    assert r.status_code == 200

    detail = client.get("/api/v1/applicant/application", headers=h).json()
    required = detail["required_documents"]
    assert "research_proposal" in required and "exam_scorecard" in required

    # submission blocked while incomplete
    r = client.post("/api/v1/applicant/application/submit", headers=h)
    assert r.status_code == 400

    # bad file type rejected
    r = client.post("/api/v1/applicant/documents", headers=h, data={"doc_type": "ssc"}, files={"file": ("x.txt", b"hello", "text/plain")})
    assert r.status_code == 400
    # photo must be an image
    r = client.post("/api/v1/applicant/documents", headers=h, data={"doc_type": "photo"}, files={"file": ("p.pdf", PDF, "application/pdf")})
    assert r.status_code == 400

    for code in required:
        content, name = (PNG, f"{code}.png") if code in ("photo", "signature") else (PDF, f"{code}.pdf")
        r = client.post("/api/v1/applicant/documents", headers=h, data={"doc_type": code}, files={"file": (name, content)})
        assert r.status_code == 201, r.text


def test_payment_and_submit(client):
    h = STATE["applicant"]
    r = client.post("/api/v1/payments/orders", headers=h, json={"purpose": "application_fee"})
    assert r.status_code == 201, r.text
    order = r.json()
    # forged signature must fail
    r = client.post("/api/v1/payments/verify", headers=h, json={"order_id": order["order_id"], "payment_id": "pay_x", "signature": "forged"})
    assert r.status_code == 400
    # new order after failure, then sandbox success
    order = client.post("/api/v1/payments/orders", headers=h, json={"purpose": "application_fee"}).json()
    r = client.post(f"/api/v1/payments/{order['payment_id']}/mock-complete", headers=h, json={"success": True})
    assert r.status_code == 200, r.text
    paid = r.json()
    assert paid["status"] == "paid" and paid["receipt_number"]
    STATE["payment_id"] = paid["id"]
    r = client.get(f"/api/v1/payments/{paid['id']}/receipt", headers=h)
    assert r.status_code == 200 and r.content.startswith(b"%PDF")
    # double payment blocked
    assert client.post("/api/v1/payments/orders", headers=h, json={"purpose": "application_fee"}).status_code == 409

    assert client.post("/api/v1/applicant/application/submit", headers=h).status_code == 400  # declaration missing
    client.post("/api/v1/applicant/application/declaration", headers=h, json={"accepted": True})
    r = client.post("/api/v1/applicant/application/submit", headers=h)
    assert r.status_code == 200, r.text
    app = r.json()["application"]
    assert app["status"] == "submitted"
    assert app["application_number"].startswith("PHD2026")
    STATE["app_id"] = app["id"]

    # locked after submission
    r = client.put(
        "/api/v1/applicant/application/contact",
        headers=h,
        json={"address_line": "Changed street", "city": "Vizag", "state": "AP", "pincode": "530002", "country": "India"},
    )
    assert r.status_code == 409
    assert client.get("/api/v1/applicant/application/pdf", headers=h).content.startswith(b"%PDF")


def test_role_enforcement(client):
    h = STATE["applicant"]
    assert client.get("/api/v1/admin/applications", headers=h).status_code == 403
    assert client.get("/api/v1/faculty/assignments", headers=h).status_code == 403
    assert client.get("/api/v1/admin/applications").status_code == 401
    coord = login(client, "coordinator@university.edu", "Demo@12345")
    assert client.post("/api/v1/admin/departments", headers=coord, json={"name": "X Dept", "code": "XD"}).status_code == 403


def test_admin_verification_flow(client):
    admin = login(client, "coordinator@university.edu", "Demo@12345")
    STATE["admin"] = admin
    page = client.get("/api/v1/admin/applications", headers=admin, params={"search": "Meghana"}).json()
    assert page["total"] == 1
    app_id = STATE["app_id"]
    assert client.post(f"/api/v1/admin/applications/{app_id}/start-review", headers=admin).status_code == 200

    detail = client.get(f"/api/v1/admin/applications/{app_id}", headers=admin).json()
    docs = [d for d in detail["detail"]["application"]["documents"] if d["is_current"]]
    # request a re-upload for one doc
    target = next(d for d in docs if d["doc_type"] == "ssc")
    r = client.post(f"/api/v1/admin/documents/{target['id']}/review", headers=admin, json={"action": "reupload_requested"})
    assert r.status_code == 422  # reason required
    r = client.post(
        f"/api/v1/admin/documents/{target['id']}/review", headers=admin, json={"action": "reupload_requested", "reason": "Blurred scan"}
    )
    assert r.status_code == 200
    # applicant re-uploads although the application is locked
    h = STATE["applicant"]
    r = client.post("/api/v1/applicant/documents", headers=h, data={"doc_type": "ssc"}, files={"file": ("ssc.pdf", PDF)})
    assert r.status_code == 201, r.text
    # but cannot replace an approved/pending document
    r = client.post("/api/v1/applicant/documents", headers=h, data={"doc_type": "masters"}, files={"file": ("m.pdf", PDF)})
    assert r.status_code == 409

    detail = client.get(f"/api/v1/admin/applications/{app_id}", headers=admin).json()
    # eligibility needs approved documents
    assert client.post(f"/api/v1/admin/applications/{app_id}/eligibility", headers=admin, json={"status": "eligible"}).status_code == 409
    for d in detail["detail"]["application"]["documents"]:
        if d["is_current"]:
            r = client.post(f"/api/v1/admin/documents/{d['id']}/review", headers=admin, json={"action": "approved"})
            assert r.status_code == 200
    detail = client.get(f"/api/v1/admin/applications/{app_id}", headers=admin).json()
    assert detail["detail"]["application"]["doc_verification_status"] == "approved"
    assert detail["reviews"]
    r = client.post(f"/api/v1/admin/applications/{app_id}/eligibility", headers=admin, json={"status": "eligible", "note": "Meets criteria"})
    assert r.status_code == 200
    r = client.post(f"/api/v1/admin/applications/{app_id}/exam", headers=admin, json={"exam_status": "qualified", "exam_score": 71.2})
    assert r.status_code == 200


def test_evaluation_interview_decision(client, outbox):
    admin = STATE["admin"]
    app_id = STATE["app_id"]
    sups = client.get("/api/v1/admin/supervisors", headers=admin).json()
    ananya = next(s for s in sups if s["name"] == "Dr. Ananya Rao")
    r = client.post(
        f"/api/v1/admin/applications/{app_id}/evaluators",
        headers=admin,
        json={"supervisor_ids": [ananya["id"]], "evaluation_type": "proposal"},
    )
    assert r.status_code == 200 and len(r.json()) == 1

    fac = login(client, "faculty.cse@university.edu", "Demo@12345")
    assignments = client.get("/api/v1/faculty/assignments", headers=fac).json()
    assert len(assignments) == 1
    ev_id = assignments[0]["evaluation"]["id"]
    view = client.get(f"/api/v1/faculty/applications/{app_id}", headers=fac).json()
    assert view["research"]["proposal_title"]
    proposal_doc = next(d for d in view["documents"] if d["doc_type"] == "research_proposal")
    assert client.get(f"/api/v1/faculty/documents/{proposal_doc['id']}/file", headers=fac).status_code == 200
    r = client.post(
        f"/api/v1/faculty/evaluations/{ev_id}",
        headers=fac,
        json={"score": 84, "comments": "Well defined problem and feasible plan.", "recommendation": "recommend"},
    )
    assert r.status_code == 200 and r.json()["status"] == "submitted"

    when = (datetime.now(timezone.utc) + timedelta(days=5)).isoformat()
    r = client.post(
        f"/api/v1/admin/applications/{app_id}/interviews",
        headers=admin,
        json={"scheduled_at": when, "mode": "online", "venue_or_link": "https://meet.example.com/phd", "panel": "Dr. Ananya Rao"},
    )
    assert r.status_code == 201, r.text
    interview_id = r.json()["id"]
    applicant_view = client.get("/api/v1/applicant/application", headers=STATE["applicant"]).json()
    assert applicant_view["interviews"][0]["status"] == "scheduled"
    assert any("Interview scheduled" in m["subject"] for m in outbox)

    r = client.put(f"/api/v1/admin/interviews/{interview_id}", headers=admin, json={"status": "completed"})
    assert r.status_code == 400
    r = client.put(f"/api/v1/admin/interviews/{interview_id}", headers=admin, json={"status": "completed", "score": 78, "remarks": "Good"})
    assert r.status_code == 200

    r = client.post(f"/api/v1/admin/applications/{app_id}/allocate-supervisor", headers=admin, json={"supervisor_id": ananya["id"]})
    assert r.status_code == 200
    r = client.post(f"/api/v1/admin/applications/{app_id}/decision", headers=admin, json={"decision": "selected", "remarks": "Strong candidate"})
    assert r.status_code == 200

    merit = client.get("/api/v1/admin/merit-list", headers=admin, params={"program_id": STATE["program_id"]}).json()
    assert merit[0]["rank"] == 1
    # 71.2*0.5 + 84*0.2 + 78*0.3 = 35.6 + 16.8 + 23.4 = 75.8
    assert abs(merit[0]["total"] - 75.8) < 0.01

    # decision hidden until published
    assert client.get("/api/v1/applicant/application", headers=STATE["applicant"]).json()["decision"] is None
    r = client.post("/api/v1/admin/merit-list/publish", headers=admin, json={"program_id": STATE["program_id"]})
    assert r.status_code == 200, r.text


def test_offer_fee_enroll(client):
    h = STATE["applicant"]
    admin = STATE["admin"]
    detail = client.get("/api/v1/applicant/application", headers=h).json()
    assert detail["decision"]["decision"] == "selected"
    assert detail["decision"]["total_score"] is None  # scores are not shown to applicants
    letter = client.get("/api/v1/applicant/admission-letter", headers=h)
    assert letter.status_code == 200 and letter.content.startswith(b"%PDF")

    # enrollment needs admission fee
    assert client.post(f"/api/v1/admin/applications/{STATE['app_id']}/enroll", headers=admin).status_code == 409
    order = client.post("/api/v1/payments/orders", headers=h, json={"purpose": "admission_fee"}).json()
    assert order["amount"] == "25000.00"
    r = client.post(f"/api/v1/payments/{order['payment_id']}/mock-complete", headers=h, json={"success": True})
    assert r.status_code == 200
    r = client.post(f"/api/v1/admin/applications/{STATE['app_id']}/enroll", headers=admin)
    assert r.status_code == 200, r.text
    detail = client.get("/api/v1/applicant/application", headers=h).json()
    assert detail["application"]["status"] == "enrolled"
    assert detail["application"]["enrollment_number"].startswith("2026CSEPHD")
    tracker = {s["key"]: s["state"] for s in detail["tracker"]}
    assert all(v == "completed" for v in tracker.values()), tracker


def test_notifications_and_helpdesk(client):
    h = STATE["applicant"]
    notes = client.get("/api/v1/notifications", headers=h).json()
    assert len(notes) >= 5
    assert client.get("/api/v1/notifications/unread-count", headers=h).json()["count"] >= 1
    client.post("/api/v1/notifications/read-all", headers=h)
    assert client.get("/api/v1/notifications/unread-count", headers=h).json()["count"] == 0
    r = client.post("/api/v1/helpdesk/tickets", headers=h, json={"subject": "Hostel", "category": "general", "message": "Is hostel available for PhD scholars?"})
    assert r.status_code == 201
    tickets = client.get("/api/v1/admin/helpdesk", headers=STATE["admin"]).json()
    r = client.post(f"/api/v1/admin/helpdesk/{tickets[0]['id']}/reply", headers=STATE["admin"], json={"response": "Yes, hostel is available.", "status": "resolved"})
    assert r.status_code == 200
    assert client.get("/api/v1/helpdesk/tickets", headers=h).json()[0]["status"] == "resolved"


def test_super_admin_pages(client):
    sa = login(client, "admin@university.edu", "Admin@12345")
    dash = client.get("/api/v1/admin/dashboard", headers=sa).json()
    assert dash["totals"]["enrolled"] == 1
    assert dash["totals"]["fees_collected"] == 26500.0
    assert client.get("/api/v1/admin/reports/summary", headers=sa).status_code == 200
    logs = client.get("/api/v1/admin/audit-logs", headers=sa).json()
    assert any(l["action"] == "application.enroll" for l in logs)
    csv_resp = client.get("/api/v1/admin/applications/export", headers=sa)
    assert csv_resp.status_code == 200 and "Application No" in csv_resp.text
    r = client.post(
        "/api/v1/admin/users",
        headers=sa,
        json={"full_name": "New Coordinator", "email": "c2@university.edu", "role": "coordinator", "password": "Coord@1234"},
    )
    assert r.status_code == 201
    r = client.put("/api/v1/admin/settings", headers=sa, json={"values": {"contact_phone": "+91 99999 11111"}})
    assert r.status_code == 200
    assert client.get("/api/v1/public/overview").json()["settings"]["contact_phone"] == "+91 99999 11111"


def test_correction_flow(client, outbox):
    email = "second.applicant@example.com"
    client.post(
        "/api/v1/auth/register",
        json={"full_name": "Second Person", "email": email, "mobile": "9876500000", "password": "Strong@123", "confirm_password": "Strong@123"},
    )
    client.post("/api/v1/auth/verify-email", json={"email": email, "code": latest_otp(outbox, email)})
    # forgot password flow
    client.post("/api/v1/auth/forgot-password", json={"email": email})
    r = client.post("/api/v1/auth/reset-password", json={"email": email, "code": latest_otp(outbox, email), "new_password": "Newpass@123"})
    assert r.status_code == 200
    h = login(client, email, "Newpass@123")
    client.post("/api/v1/applicant/application", headers=h)
    # build a minimal complete application quickly using reserved category fee
    client.put(
        "/api/v1/applicant/application/personal",
        headers=h,
        json={"program_id": STATE["program_id"], "date_of_birth": "1998-01-01", "gender": "Male", "nationality": "Indian", "category": "OBC",
              "father_name": "Father", "id_proof_type": "Passport", "id_proof_last4": "9Z9Z"},
    )
    client.put("/api/v1/applicant/application/contact", headers=h, json={"address_line": "Some street 1", "city": "Guntur", "state": "AP", "pincode": "522001", "country": "India"})
    client.put("/api/v1/applicant/application/academics", headers=h, json={"records": [
        {"level": "bachelors", "degree": "B.Sc", "institution": "ANU", "year_of_passing": 2019, "score": 70, "score_type": "percentage"},
        {"level": "masters", "degree": "M.Sc", "institution": "ANU", "year_of_passing": 2021, "score": 75, "score_type": "percentage"}]})
    client.put("/api/v1/applicant/application/research", headers=h, json={"research_area": "Machine Learning", "research_interests": "Graph neural networks for chemistry",
               "proposal_title": "GNNs", "proposal_abstract": "Short abstract here."})
    client.put("/api/v1/applicant/application/exams", headers=h, json={"exams": [{"exam_name": "UGC-JRF", "exam_year": 2023, "exemption_claimed": True, "exemption_reason": "JRF holder"}]})
    detail = client.get("/api/v1/applicant/application", headers=h).json()
    assert detail["application_fee"] == "750.00"
    for code in detail["required_documents"]:
        content = PNG if code in ("photo", "signature") else PDF
        client.post("/api/v1/applicant/documents", headers=h, data={"doc_type": code}, files={"file": (f"{code}.bin", content)})
    order = client.post("/api/v1/payments/orders", headers=h, json={"purpose": "application_fee"}).json()
    client.post(f"/api/v1/payments/{order['payment_id']}/mock-complete", headers=h, json={"success": True})
    client.post("/api/v1/applicant/application/declaration", headers=h, json={"accepted": True})
    r = client.post("/api/v1/applicant/application/submit", headers=h)
    assert r.status_code == 200, r.text
    app_id = r.json()["application"]["id"]
    number = r.json()["application"]["application_number"]

    admin = STATE["admin"]
    r = client.post(f"/api/v1/admin/applications/{app_id}/request-correction", headers=admin, json={"note": "Correct your mother's name"})
    assert r.status_code == 200
    r = client.put("/api/v1/applicant/application/contact", headers=h, json={"address_line": "Corrected street", "city": "Guntur", "state": "AP", "pincode": "522001", "country": "India"})
    assert r.status_code == 200
    client.post("/api/v1/applicant/application/declaration", headers=h, json={"accepted": True})
    r = client.post("/api/v1/applicant/application/submit", headers=h)
    assert r.status_code == 200
    assert r.json()["application"]["application_number"] == number  # number is kept


def test_webhook_signature(client):
    r = client.post("/api/v1/payments/webhook", content=b'{"event":"payment.captured"}', headers={"X-Razorpay-Signature": "bad"})
    assert r.status_code == 400
