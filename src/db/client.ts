import "dotenv/config";
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { SecretsManagerClient, GetSecretValueCommand } from '@aws-sdk/client-secrets-manager'


// 读取 .env 文件，让 process.env.DATABASE_URL 可用。
// 引入 Drizzle 和 PostgreSQL 驱动的连接方式。
// 引入 PostgreSQL 驱动

type DbSecret = {
    username: string
    password: string
    host: string
    port: number
    dbname?: string
    database?: string
}

let dbInstance: ReturnType<typeof drizzle> | null = null

async function getDatabaseUrlFromSecret() {
  const secretArn = process.env.DATABASE_SECRET_ARN

  if (!secretArn) {
    throw new Error('DATABASE_URL or DATABASE_SECRET_ARN is required')
  }

  const client = new SecretsManagerClient({
    region: process.env.AWS_REGION || 'ap-northeast-1',
  })

  const response = await client.send(
    new GetSecretValueCommand({
      SecretId: secretArn,
    })
  )

  if (!response.SecretString) {
    throw new Error('Database secret has no SecretString')
  }

  const secret = JSON.parse(response.SecretString) as DbSecret

  const host = secret.host || process.env.DB_HOST
  const port = secret.port || Number(process.env.DB_PORT || 5432)
  const dbname = secret.dbname || secret.database || process.env.DB_NAME || 'appdb'

  if (!host) {
    throw new Error('DB_HOST is required')
  }

  return `postgres://${encodeURIComponent(secret.username)}:${encodeURIComponent(
    secret.password
  )}@${host}:${port}/${dbname}`
}
// 本地有 DATABASE_URL -> 用本地 Docker PostgreSQL
// AWS Lambda 没有 DATABASE_URL -> 用 DATABASE_SECRET_ARN 读取 Secrets Manager
export async function getDb () {
    if (dbInstance) {
        return dbInstance
    }
    const databaseUrl = process.env.DATABASE_URL || (await getDatabaseUrlFromSecret())

    const client = postgres(databaseUrl, {
        ssl: process.env.DB_SSL === 'true' ? 'require' : false,
    })
    dbInstance = drizzle(client)

    return dbInstance
}
