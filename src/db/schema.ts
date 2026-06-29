import {
    integer,
    pgTable,
    serial,
    text,
    timestamp,
} from "drizzle-orm/pg-core";

export const githubProfiles = pgTable("github_profiles", {
    id: serial("id").primaryKey(), // 本地数据库自己的 ID，自动递增，主键。
    githubId: integer('github_id').notNull().unique(), // GitHub 用户 ID，不能为空，并且不能重复。
    login: text('login').notNull(), // GitHub 用户名，不能为空。
    name: text('name'), // GitHub 昵称，可以为空。
    avatarUrl: text('avatar_url'),
    htmlUrl: text('html_url'),
    // createdAt / updatedAt 记录创建时间和更新时间。
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
})