-- 初始 Profile 表。IF NOT EXISTS 兼容迁移到 Go 之前已经由 Drizzle 建表的环境。
CREATE TABLE IF NOT EXISTS github_profiles (
    id serial PRIMARY KEY NOT NULL,
    github_id integer NOT NULL UNIQUE,
    login text NOT NULL,
    name text,
    avatar_url text,
    html_url text,
    created_at timestamp DEFAULT NOW() NOT NULL,
    updated_at timestamp DEFAULT NOW() NOT NULL
);
