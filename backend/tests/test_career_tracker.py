from datetime import UTC, datetime, timedelta
from io import BytesIO

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.jobs.scheduler import process_career_reminders
from app.models.productivity import JobApplication


def test_career_crud_reach_out_aging_and_milestones(
    client: TestClient, auth_headers: dict[str, str], db_session: Session
) -> None:
    # 1. Create job application (not reached out yet)
    res = client.post(
        "/api/v1/career/applications",
        json={
            "company_name": "PT Nusantara Tech",
            "role_title": "Backend Engineer",
            "application_stage": "applied",
            "has_reached_out": False,
            "work_mode": "hybrid",
            "location": "Jakarta",
            "hr_contact": "Budi HR",
        },
        headers=auth_headers,
    )
    assert res.status_code == 201
    app_id = res.json()["id"]
    assert res.json()["has_reached_out"] is False
    assert res.json()["days_since_created"] == 0
    assert res.json()["days_since_updated"] == 0

    # 2. Simulate 7 days passing without update -> 7d reminder triggers once
    app_row = db_session.get(JobApplication, app_id)
    assert app_row is not None
    seven_days_ago = datetime.now(UTC) - timedelta(days=7)
    app_row.last_activity_at = seven_days_ago
    db_session.commit()

    trig_7d = process_career_reminders(db_session)
    assert (app_id, "7d") in trig_7d

    # Running again on day 7 should NOT re-trigger 7d
    assert (app_id, "7d") not in process_career_reminders(db_session)

    # 3. Simulate 14 days passing -> 14d reminder triggers once
    app_row.last_activity_at = datetime.now(UTC) - timedelta(days=14)
    db_session.commit()
    trig_14d = process_career_reminders(db_session)
    assert (app_id, "14d") in trig_14d

    # 4. Touch / Follow-up resets timer and milestone to 0
    touched = client.post(f"/api/v1/career/applications/{app_id}/touch", headers=auth_headers)
    assert touched.status_code == 200
    assert touched.json()["days_since_updated"] == 0
    assert touched.json()["last_followup_milestone"] == 0

    # 5. Mark as Reached Out (RO)
    ro = client.patch(
        f"/api/v1/career/applications/{app_id}",
        json={"has_reached_out": True, "reach_out_channel": "LinkedIn"},
        headers=auth_headers,
    )
    assert ro.status_code == 200
    assert ro.json()["has_reached_out"] is True
    assert ro.json()["reach_out_date"] is not None

    # 6. List & summary filter
    listed = client.get("/api/v1/career/applications?has_reached_out=true", headers=auth_headers)
    assert listed.status_code == 200
    assert listed.json()["summary"]["reached_out"] == 1
    assert len(listed.json()["items"]) == 1


def test_career_scan_screenshot_fallback(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    # Minimal 1x1 PNG bytes
    png_bytes = (
        b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
        b"\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\nIDATx\x9cc\x00\x01\x00"
        b"\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
    )
    resp = client.post(
        "/api/v1/career/scan-screenshot",
        files={"file": ("loker.png", BytesIO(png_bytes), "image/png")},
        headers=auth_headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["screenshot_url"].startswith("/uploads/job_")
    assert data["ocr_status"] == "failed"


def test_career_import_excel_smart_upsert(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    import openpyxl

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "LOWONGAN_LINK_SENDIRI"
    ws.append(["Judul Sheet"])
    ws.append([])
    ws.append([])
    ws.append(["Pilih ☑", "Portal", "Perusahaan", "Judul Posisi", "Lokasi", "Status Lamaran", "Link Lamar"])
    ws.append([1, "Shopee Careers", "Shopee (Sea Labs)", "AI Solutions Engineer", "Jakarta (Hybrid)", "Belum Dilamar", "Lamar ->"])
    ws["G5"].hyperlink = "https://careers.shopee.co.id/123"
    ws.append([0, "LinkedIn", "PT Skip", "QA Engineer", "Bandung", "Belum Dilamar", ""])

    buf = BytesIO()
    wb.save(buf)
    buf.seek(0)

    # First import with only_selected=true -> 1 imported, 1 skipped
    res1 = client.post(
        "/api/v1/career/import-excel?only_selected=true",
        files={"file": ("loker.xlsx", buf, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
        headers=auth_headers,
    )
    assert res1.status_code == 200
    assert res1.json()["imported_count"] == 1
    assert res1.json()["skipped_count"] == 1

    # Update row 5 status to Sudah Dilamar and re-import -> 1 updated, 0 imported
    ws["F5"] = "Sudah Dilamar"
    buf2 = BytesIO()
    wb.save(buf2)
    buf2.seek(0)

    res2 = client.post(
        "/api/v1/career/import-excel?only_selected=true",
        files={"file": ("loker.xlsx", buf2, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
        headers=auth_headers,
    )
    assert res2.status_code == 200
    assert res2.json()["imported_count"] == 0
    assert res2.json()["updated_count"] == 1

    listed = client.get("/api/v1/career/applications", headers=auth_headers).json()
    assert len(listed["items"]) == 1
    assert listed["items"][0]["application_stage"] == "applied"
    assert listed["items"][0]["job_url"] == "https://careers.shopee.co.id/123"
    assert listed["items"][0]["work_mode"] == "hybrid"


def test_local_ocr_heuristic_parsers() -> None:
    from decimal import Decimal
    from app.services.local_ocr import parse_job_text_heuristic, parse_receipt_text_heuristic

    receipt_txt = "Kopi Kenangan\n2026-12-08\nLatte 25.000\nGrand Total Rp 55.000"
    r = parse_receipt_text_heuristic(receipt_txt)
    assert r["merchant"] == "Kopi Kenangan"
    assert r["date"] == "2026-12-08"
    assert r["total"] == Decimal("55000")

    job_txt = "PT Maju Jaya\nBackend Python Developer\nHybrid - Jakarta\nSend CV to hr@majujaya.id\nLinkedIn"
    j = parse_job_text_heuristic(job_txt)
    assert j["company_name"] == "PT Maju Jaya"
    assert j["role_title"] == "Backend Python Developer"
    assert j["work_mode"] == "hybrid"
    assert j["location"] == "Jakarta"
    assert j["hr_contact"] == "hr@majujaya.id"
    assert j["source"] == "LinkedIn"
