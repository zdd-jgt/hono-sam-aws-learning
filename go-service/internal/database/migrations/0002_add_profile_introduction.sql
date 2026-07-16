-- 为个人介绍页增加持久化字段；兼容已经手工或通过旧 migration 添加过字段的环境。
ALTER TABLE github_profiles
    ADD COLUMN IF NOT EXISTS introduction text;
