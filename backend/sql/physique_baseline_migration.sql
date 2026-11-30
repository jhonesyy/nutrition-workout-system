CREATE TABLE IF NOT EXISTS workout.physique_baseline_photos (
    id BIGSERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL
        REFERENCES core.users(id)
        ON DELETE CASCADE,
    secure_url TEXT NOT NULL,
    public_id TEXT NOT NULL,
    original_filename VARCHAR(255),
    file_bytes BIGINT,
    file_format VARCHAR(20),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_physique_baseline_user_created
ON workout.physique_baseline_photos (user_id, created_at DESC);