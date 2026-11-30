CREATE TABLE login_sessions (
    id TEXT PRIMARY KEY,
    account TEXT NOT NULL,
    name TEXT NOT NULL,
    token TEXT NOT NULL,
    expires BIGINT NOT NULL
);
