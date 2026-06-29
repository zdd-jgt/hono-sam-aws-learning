import "dotenv/config";
import { defineConfig } from "drizzle-kit";

export default defineConfig({
    schema: "./src/db/schema.ts", // 告诉 Drizzle 表结构写在哪里。
    out: "./drizzle", // 生成的 migration 文件放在哪里。
    dialect: 'postgresql', // 告诉 Drizzle 我们用的是 PostgreSQL。
    dbCredentials: { // 从 .env 读取数据库连接地址。
        url: process.env.DATABASE_URL!,
    },
})