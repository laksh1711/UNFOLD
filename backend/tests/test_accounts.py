import os
import unittest
from http.cookies import SimpleCookie
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import Mock, patch
from urllib.parse import parse_qs, urlparse

from fastapi.testclient import TestClient

from app import sessions
from app.config import settings
from app.main import app
from app.services.analysis_service import create_repository
from app.store import store


class AccountTests(unittest.TestCase):
    def setUp(self):
        storage_dir = self.enterContext(TemporaryDirectory())
        self.enterContext(patch.object(settings, "storage_dir", Path(storage_dir)))
        self.enterContext(patch.object(settings, "database_url", ""))
        self.client = TestClient(app)

    def test_local_session_persists_across_requests(self):
        value = sessions.issue("github:5", "Tester", "private-token")
        self.client.cookies.set(sessions.COOKIE, value)

        response = self.client.get("/api/auth/session")

        self.assertEqual(response.json(), {"user": {"name": "Tester", "provider": "github"}})
        if os.name == "posix":
            import stat

            mode = stat.S_IMODE((settings.storage_dir / "sessions.sqlite3").stat().st_mode)
            self.assertEqual(mode, 0o600)

    def test_provider_callbacks_create_and_revoke_sessions(self):
        for provider, identity in [("google", {"sub": "42"}), ("github", {"id": 42})]:
            with self.subTest(provider=provider), patch.object(settings, provider + "_client_id", "client"), patch.object(settings, provider + "_client_secret", "secret"):
                path = f"/api/auth/{provider}"
                start = self.client.get(path + "/login", follow_redirects=False)
                query = parse_qs(urlparse(start.headers["location"]).query)
                self.assertEqual(query["code_challenge_method"], ["S256"])
                flow = SimpleCookie(start.headers["set-cookie"])["unfold_flow"].value
                args = {"code": "example", "state": query["state"][0]}
                with patch("app.routes.auth.requests.post", return_value=Mock(json=lambda: {"access_token": "provider-token"})) as exchange, patch("app.routes.auth.requests.get", return_value=Mock(json=lambda: identity)):
                    rejected = self.client.get(path + "/callback", params={**args, "state": "incorrect"}, follow_redirects=False)
                    self.assertIn("error=", rejected.headers["location"])
                    exchange.assert_not_called()
                    complete = self.client.get(path + "/callback", params=args, headers={"cookie": "unfold_flow=" + flow}, follow_redirects=False)
                    self.assertTrue(complete.headers["location"].endswith("/dashboard"))
                    self.assertNotIn("provider-token", complete.headers["set-cookie"])
                self.assertEqual(self.client.get("/api/auth/session").json()["user"]["provider"], provider)
                self.assertEqual(self.client.post("/api/auth/logout").status_code, 204)
                self.assertIsNone(self.client.get("/api/auth/session").json()["user"])

    def test_private_analysis_visibility(self):
        repo = create_repository("private", settings.storage_dir, account_id="github:1")
        self.addCleanup(store.delete, repo["id"])
        for account in [None, "github:2", "github:1"]:
            self.client.cookies.clear()
            if account:
                value = sessions.issue(account, "Tester", "example")
                self.addCleanup(sessions.revoke, value)
                self.client.cookies.set(sessions.COOKIE, value)
            ids = [row["id"] for row in self.client.get("/api/repositories").json()]
            self.assertEqual(repo["id"] in ids, account == "github:1")
            base = "/api/repositories/" + repo["id"]
            self.assertEqual(self.client.get(base).status_code, 200 if account == "github:1" else 404)
            if account != "github:1":
                self.assertEqual(self.client.get(base + "/graph").status_code, 404)
                self.assertEqual(self.client.post(base + "/summarize").status_code, 404)
                self.assertEqual(self.client.delete(base).status_code, 404)

    def test_starred_pagination(self):
        value = sessions.issue("github:3", "Tester", "example")
        self.addCleanup(sessions.revoke, value)
        self.client.cookies.set(sessions.COOKIE, value)
        result = Mock(status_code=200, links={"next": {}}, json=lambda: [])
        with patch("app.routes.auth.requests.get", return_value=result) as get:
            response = self.client.get("/api/auth/github/repositories?kind=starred&page=2")
            self.assertEqual(response.json(), {"items": [], "next": 3})
            self.assertEqual(get.call_args.args[0], "https://api.github.com/user/starred")
            self.assertEqual(get.call_args.kwargs["params"]["page"], 2)

    def test_selected_private_repo_reaches_graph(self):
        from zipfile import ZipFile

        def archive(owner, repository, ref, destination, token):
            self.assertEqual((owner, repository, ref, token), ("octo", "example", "HEAD", "private-token"))
            with ZipFile(destination, "w") as zipped:
                zipped.writestr("example-main/main.py", "import helper\n")
                zipped.writestr("example-main/helper.py", "value = 1\n")

        with TemporaryDirectory() as tmp, patch.object(settings, "storage_dir", Path(tmp)), patch(
            "app.services.github_service._download_archive", side_effect=archive
        ):
            value = sessions.issue("github:4", "Tester", "private-token")
            self.client.cookies.set(sessions.COOKIE, value)
            response = self.client.post("/api/repositories/import-github", json={"url": "https://github.com/octo/example"})
            self.assertEqual(response.status_code, 200)
            repo_id = response.json()["id"]
            self.addCleanup(store.delete, repo_id)
            graph = self.client.get(f"/api/repositories/{repo_id}/graph")
            self.assertEqual(graph.status_code, 200)
            self.assertTrue(graph.json()["edges"])
            sessions.revoke(value)

    def test_expired_account_workspace_cannot_create_guest_import(self):
        response = self.client.post("/api/repositories/sample", headers={"X-Unfold-Workspace": "account"})
        self.assertEqual(response.status_code, 401)
