package database

import (
	"context"
	"embed"
	"fmt"
	"io/fs"
	"sort"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// migrationFiles 是 Go 服务唯一使用的数据库迁移来源。
// 文件名按版本排序，已经执行过的版本记录在 _go_schema_migrations 表中。
//
//go:embed migrations/*.sql
var migrationFiles embed.FS

// 使用 PostgreSQL Advisory Lock，避免多个 Go Task 同时初始化数据库。
const schemaLockID int64 = 2026062701

func EnsureSchema(ctx context.Context, pool *pgxpool.Pool, schema string) error {
	connection, err := pool.Acquire(ctx)
	if err != nil {
		return fmt.Errorf("acquire migration connection: %w", err)
	}
	defer connection.Release()

	if _, err := connection.Exec(
		ctx,
		"SELECT pg_advisory_lock($1)",
		schemaLockID,
	); err != nil {
		return fmt.Errorf("acquire schema lock: %w", err)
	}

	// 即使初始化失败，连接关闭时 PostgreSQL 也会自动释放这个锁。
	defer func() {
		_, _ = connection.Exec(
			context.Background(),
			"SELECT pg_advisory_unlock($1)",
			schemaLockID,
		)
	}()

	// pgx.Identifier 会对 Schema 名进行安全转义；config 层还会限制可用字符。
	schemaIdentifier := pgx.Identifier{schema}.Sanitize()
	if _, err := connection.Exec(
		ctx,
		"CREATE SCHEMA IF NOT EXISTS "+schemaIdentifier,
	); err != nil {
		return fmt.Errorf("create database schema %s: %w", schema, err)
	}

	if _, err := connection.Exec(ctx, `
		CREATE TABLE IF NOT EXISTS _go_schema_migrations (
			version text PRIMARY KEY,
			applied_at timestamptz NOT NULL DEFAULT NOW()
		)
	`); err != nil {
		return fmt.Errorf("create migration journal: %w", err)
	}

	migrations, err := loadMigrations()
	if err != nil {
		return err
	}
	for _, migration := range migrations {
		var applied bool
		if err := connection.QueryRow(
			ctx,
			"SELECT EXISTS (SELECT 1 FROM _go_schema_migrations WHERE version = $1)",
			migration.version,
		).Scan(&applied); err != nil {
			return fmt.Errorf("check migration %s: %w", migration.version, err)
		}
		if applied {
			continue
		}
		if err := applyMigration(ctx, connection, migration); err != nil {
			return err
		}
	}

	return nil
}

type migration struct {
	version string
	sql     string
}

func loadMigrations() ([]migration, error) {
	entries, err := fs.ReadDir(migrationFiles, "migrations")
	if err != nil {
		return nil, fmt.Errorf("read embedded migrations: %w", err)
	}

	versions := make([]string, 0, len(entries))
	for _, entry := range entries {
		if !entry.IsDir() && strings.HasSuffix(entry.Name(), ".sql") {
			versions = append(versions, entry.Name())
		}
	}
	sort.Strings(versions)

	migrations := make([]migration, 0, len(versions))
	for _, version := range versions {
		contents, err := migrationFiles.ReadFile("migrations/" + version)
		if err != nil {
			return nil, fmt.Errorf("read migration %s: %w", version, err)
		}
		migrations = append(migrations, migration{version: version, sql: string(contents)})
	}
	return migrations, nil
}

func applyMigration(ctx context.Context, connection *pgxpool.Conn, migration migration) error {
	transaction, err := connection.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin migration %s: %w", migration.version, err)
	}
	defer func() { _ = transaction.Rollback(context.Background()) }()

	if _, err := transaction.Exec(ctx, migration.sql); err != nil {
		return fmt.Errorf("apply migration %s: %w", migration.version, err)
	}
	if _, err := transaction.Exec(
		ctx,
		"INSERT INTO _go_schema_migrations (version) VALUES ($1)",
		migration.version,
	); err != nil {
		return fmt.Errorf("record migration %s: %w", migration.version, err)
	}
	if err := transaction.Commit(ctx); err != nil {
		return fmt.Errorf("commit migration %s: %w", migration.version, err)
	}
	return nil
}
