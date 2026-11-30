from __future__ import annotations

import uuid
from threading import Lock
from typing import Any

from app.config import settings
from app.database import get_pool


CORE_FIELDS = {"id", "name", "owner", "created_at", "status", "stage", "error", "analysis"}


class RepositoryStore:
    def __init__(self) -> None:
        self._lock = Lock()
        self._repos: dict[str, dict[str, Any]] = {}

    def create(self, repo: dict[str, Any]) -> dict[str, Any]:
        pool = get_pool()
        if pool is None:
            with self._lock:
                self._repos[repo["id"]] = repo
                return repo

        metadata = {key: value for key, value in repo.items() if key not in CORE_FIELDS}
        job_id = uuid.uuid4().hex
        with pool.connection() as connection:
            connection.execute(
                """
                INSERT INTO repositories
                    (id, name, owner, created_at, status, stage, error, current_job_id)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    repo["id"],
                    repo["name"],
                    repo.get("owner", "local"),
                    repo["created_at"],
                    repo["status"],
                    repo.get("stage"),
                    repo.get("error"),
                    job_id,
                ),
            )
            connection.execute(
                "INSERT INTO repository_metadata (repository_id, data) VALUES (%s, %s)",
                (repo["id"], _jsonb(metadata)),
            )
            connection.execute(
                """
                INSERT INTO processing_jobs (id, repository_id, status, stage, error)
                VALUES (%s, %s, %s, %s, %s)
                """,
                (job_id, repo["id"], repo["status"], repo.get("stage"), repo.get("error")),
            )
            if repo.get("analysis") is not None:
                self._replace_analysis(connection, repo["id"], repo["analysis"], metadata.get("source_shards") or {})
        return repo

    def get(self, repo_id: str) -> dict[str, Any] | None:
        pool = get_pool()
        if pool is None:
            with self._lock:
                repo = self._repos.get(repo_id)
                return dict(repo) if repo else None
        with pool.connection() as connection:
            return self._get_from_connection(connection, repo_id)

    def update(self, repo_id: str, **changes: Any) -> dict[str, Any] | None:
        pool = get_pool()
        if pool is None:
            with self._lock:
                repo = self._repos.get(repo_id)
                if not repo:
                    return None
                repo.update(changes)
                return dict(repo)

        core_changes = {key: value for key, value in changes.items() if key in CORE_FIELDS - {"id", "created_at", "analysis"}}
        metadata_changes = {
            key: value for key, value in changes.items() if key not in CORE_FIELDS and key != "created_at"
        }
        with pool.connection() as connection:
            with connection.transaction():
                row = connection.execute(
                    """
                    SELECT r.current_job_id, r.status, m.data
                    FROM repositories r
                    JOIN repository_metadata m ON m.repository_id = r.id
                    WHERE r.id = %s
                    FOR UPDATE OF r, m
                    """,
                    (repo_id,),
                ).fetchone()
                if not row:
                    return None
                job_id, previous_status, current_metadata = row
                metadata = dict(current_metadata or {})
                metadata.update(metadata_changes)

                if core_changes:
                    assignments = ", ".join(f"{key} = %s" for key in core_changes)
                    connection.execute(
                        f"UPDATE repositories SET {assignments} WHERE id = %s",
                        (*core_changes.values(), repo_id),
                    )

                if metadata_changes:
                    connection.execute(
                        "UPDATE repository_metadata SET data = %s WHERE repository_id = %s",
                        (_jsonb(metadata), repo_id),
                    )

                if "analysis" in changes:
                    analysis = changes["analysis"]
                    if analysis is None:
                        connection.execute("DELETE FROM analysis_results WHERE repository_id = %s", (repo_id,))
                        connection.execute("DELETE FROM repository_files WHERE repository_id = %s", (repo_id,))
                    else:
                        source_shards = metadata.get("source_shards", {})
                        self._replace_analysis(connection, repo_id, analysis, source_shards or {})

                if any(key in core_changes for key in ("status", "stage", "error")):
                    status = core_changes.get("status", previous_status)
                    stage = core_changes.get("stage")
                    error = core_changes.get("error")
                    connection.execute(
                        """
                        UPDATE processing_jobs
                        SET status = %s,
                            stage = COALESCE(%s, stage),
                            error = %s,
                            attempts = attempts + CASE WHEN %s = 'analyzing' AND status IN ('ready', 'failed') THEN 1 ELSE 0 END,
                            updated_at = now(),
                            finished_at = CASE WHEN %s IN ('ready', 'failed') THEN now() ELSE NULL END
                        WHERE id = %s
                        """,
                        (status, stage, error, status, status, job_id),
                    )

                return self._get_from_connection(connection, repo_id)

    def delete(self, repo_id: str) -> bool:
        pool = get_pool()
        if pool is None:
            with self._lock:
                return self._repos.pop(repo_id, None) is not None
        with pool.connection() as connection:
            result = connection.execute("DELETE FROM repositories WHERE id = %s", (repo_id,))
            return result.rowcount > 0

    def visible(self, repo_id: str, account: str | None) -> bool:
        pool = get_pool()
        if pool is None:
            with self._lock:
                repo = self._repos.get(repo_id)
                return repo is not None and repo.get("account_id") == account
        with pool.connection() as connection:
            return connection.execute(
                "SELECT 1 FROM repository_metadata WHERE repository_id = %s AND data->>'account_id' IS NOT DISTINCT FROM %s",
                (repo_id, account),
            ).fetchone() is not None

    def list(self, account: str | None = None) -> list[dict[str, Any]]:
        pool = get_pool()
        if pool is None:
            with self._lock:
                return [self._public_view(repo) for repo in self._repos.values() if repo.get("account_id") == account]
        with pool.connection() as connection:
            rows = connection.execute(
                """
                SELECT r.id, r.name, r.owner, r.created_at, r.status, r.stage, r.error,
                       m.data->>'language' AS language,
                       COALESCE((m.data->>'file_count')::integer, 0) AS file_count,
                       COALESCE((m.data->>'analyzed_files')::integer, 0) AS analyzed_files,
                       m.data->>'warning' AS warning
                FROM repositories r
                JOIN repository_metadata m ON m.repository_id = r.id
                WHERE m.data->>'account_id' IS NOT DISTINCT FROM %s
                ORDER BY r.created_at DESC
                """, (account,)
            ).fetchall()
        return [self._public_view(dict(zip(_PUBLIC_COLUMNS, row))) for row in rows]

    def public(self, repo_id: str) -> dict[str, Any] | None:
        repo = self.get(repo_id)
        return self._public_view(repo) if repo else None

    def health(self) -> bool:
        pool = get_pool()
        if pool is None:
            return not settings.is_vercel
        with pool.connection() as connection:
            connection.execute("SELECT 1 FROM repositories LIMIT 1")
        return True

    @staticmethod
    def _get_from_connection(connection, repo_id: str) -> dict[str, Any] | None:
        row = connection.execute(
            """
            SELECT r.id, r.name, r.owner, r.created_at, r.status, r.stage, r.error,
                   m.data, a.payload
            FROM repositories r
            JOIN repository_metadata m ON m.repository_id = r.id
            LEFT JOIN analysis_results a ON a.repository_id = r.id
            WHERE r.id = %s
            """,
            (repo_id,),
        ).fetchone()
        if not row:
            return None
        repo_id, name, owner, created_at, status, stage, error, metadata, analysis = row
        return {
            "id": repo_id,
            "name": name,
            "owner": owner,
            "created_at": created_at,
            "status": status,
            "stage": stage,
            "error": error,
            **(metadata or {}),
            "analysis": analysis,
        }

    @staticmethod
    def _replace_analysis(connection, repo_id: str, analysis: dict[str, Any], source_shards: dict[str, str]) -> None:
        connection.execute(
            """
            INSERT INTO analysis_results (repository_id, payload, updated_at)
            VALUES (%s, %s, now())
            ON CONFLICT (repository_id)
            DO UPDATE SET payload = EXCLUDED.payload, updated_at = now()
            """,
            (repo_id, _jsonb(analysis)),
        )
        connection.execute("DELETE FROM repository_files WHERE repository_id = %s", (repo_id,))
        rows = [
            (
                repo_id,
                file["id"],
                file["path"],
                _jsonb(file),
                source_shards.get(file["path"]),
            )
            for file in analysis.get("files", [])
        ]
        if rows:
            with connection.cursor() as cursor:
                cursor.executemany(
                    """
                    INSERT INTO repository_files (repository_id, file_id, path, metadata, blob_path)
                    VALUES (%s, %s, %s, %s, %s)
                    """,
                    rows,
                )

    @staticmethod
    def _public_view(repo: dict[str, Any]) -> dict[str, Any]:
        return {
            "id": repo["id"],
            "name": repo["name"],
            "owner": repo.get("owner", "local"),
            "created_at": repo["created_at"],
            "status": repo["status"],
            "stage": repo.get("stage"),
            "graph_version": repo.get("graph_version"),
            "error": repo.get("error"),
            "language": repo.get("language"),
            "file_count": repo.get("file_count", 0),
            "analyzed_files": repo.get("analyzed_files", 0),
            "warning": repo.get("warning"),
        }


def _jsonb(value: Any):
    from psycopg.types.json import Jsonb

    return Jsonb(value)


_PUBLIC_COLUMNS = (
    "id",
    "name",
    "owner",
    "created_at",
    "status",
    "stage",
    "error",
    "language",
    "file_count",
    "analyzed_files",
    "warning",
)


store = RepositoryStore()
