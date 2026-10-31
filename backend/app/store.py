from __future__ import annotations

from threading import Lock
from typing import Any


class RepositoryStore:
    def __init__(self) -> None:
        self._lock = Lock()
        self._repos: dict[str, dict[str, Any]] = {}

    def create(self, repo: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            self._repos[repo["id"]] = repo
            return repo

    def get(self, repo_id: str) -> dict[str, Any] | None:
        with self._lock:
            repo = self._repos.get(repo_id)
            return dict(repo) if repo else None

    def update(self, repo_id: str, **changes: Any) -> dict[str, Any] | None:
        with self._lock:
            repo = self._repos.get(repo_id)
            if not repo:
                return None
            repo.update(changes)
            return dict(repo)

    def delete(self, repo_id: str) -> bool:
        with self._lock:
            return self._repos.pop(repo_id, None) is not None

    def list(self) -> list[dict[str, Any]]:
        with self._lock:
            return [self._public_view(repo) for repo in self._repos.values()]

    def public(self, repo_id: str) -> dict[str, Any] | None:
        repo = self.get(repo_id)
        return self._public_view(repo) if repo else None

    @staticmethod
    def _public_view(repo: dict[str, Any]) -> dict[str, Any]:
        return {
            "id": repo["id"],
            "name": repo["name"],
            "owner": repo.get("owner", "local"),
            "created_at": repo["created_at"],
            "status": repo["status"],
            "stage": repo.get("stage"),
            "error": repo.get("error"),
            "language": repo.get("language"),
            "file_count": repo.get("file_count", 0),
            "analyzed_files": repo.get("analyzed_files", 0),
            "warning": repo.get("warning"),
        }


store = RepositoryStore()
