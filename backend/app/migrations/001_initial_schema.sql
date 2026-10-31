CREATE TABLE repositories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    owner TEXT NOT NULL DEFAULT 'local',
    created_at TIMESTAMPTZ NOT NULL,
    status TEXT NOT NULL,
    stage TEXT,
    error TEXT,
    current_job_id TEXT NOT NULL
);

CREATE TABLE repository_metadata (
    repository_id TEXT PRIMARY KEY REFERENCES repositories(id) ON DELETE CASCADE,
    data JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE analysis_results (
    repository_id TEXT PRIMARY KEY REFERENCES repositories(id) ON DELETE CASCADE,
    payload JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE repository_files (
    repository_id TEXT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
    file_id TEXT NOT NULL,
    path TEXT NOT NULL,
    metadata JSONB NOT NULL,
    blob_path TEXT,
    PRIMARY KEY (repository_id, file_id),
    UNIQUE (repository_id, path)
);

CREATE INDEX repository_files_path_idx ON repository_files (repository_id, path);

CREATE TABLE processing_jobs (
    id TEXT PRIMARY KEY,
    repository_id TEXT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
    status TEXT NOT NULL,
    stage TEXT,
    error TEXT,
    attempts INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at TIMESTAMPTZ
);

CREATE INDEX processing_jobs_repository_created_idx
    ON processing_jobs (repository_id, created_at DESC);
