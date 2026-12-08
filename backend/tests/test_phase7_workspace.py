from fastapi.testclient import TestClient


def test_notes_fts_and_ideas_crud(client: TestClient, auth_headers: dict[str, str]) -> None:
    n1 = client.post(
        "/api/v1/notes",
        json={"title": "Belajar Rust", "content": "Cargo dan ownership system", "tags": ["tech"]},
        headers=auth_headers,
    )
    assert n1.status_code == 201

    search = client.get("/api/v1/notes?q=ownership", headers=auth_headers)
    assert search.status_code == 200
    assert len(search.json()) == 1
    assert search.json()[0]["title"] == "Belajar Rust"

    idea = client.post(
        "/api/v1/ideas",
        json={"title": "SaaS Pajak", "priority": "high", "tags": ["fintech"]},
        headers=auth_headers,
    )
    assert idea.status_code == 201
    idea_id = idea.json()["id"]

    upd = client.patch(
        f"/api/v1/ideas/{idea_id}",
        json={"status": "in_progress"},
        headers=auth_headers,
    )
    assert upd.status_code == 200
    assert upd.json()["status"] == "in_progress"
