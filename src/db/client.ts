import "dotenv/config";
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

// 读取 .env 文件，让 process.env.DATABASE_URL 可用。
// 引入 Drizzle 和 PostgreSQL 驱动的连接方式。
// 引入 PostgreSQL 驱动


let dbInstance: ReturnType<typeof drizzle> | null = null

export function getDb () {
    // 读取数据库连接地址。
    const connectionString = process.env.DATABASE_URL;

    // 如果没配置数据库地址，就直接报错，避免程序带着错误配置继续运行。
    if (!connectionString) {
        throw new Error('DATABASE_URL is required')
    }
    if (!dbInstance) {
        // 创建 PostgreSQL 连接客户端。
        const client = postgres(connectionString)
        dbInstance = drizzle(client)
    }
    return dbInstance
}