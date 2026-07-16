package database

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5/pgxpool"
)

// OpenPool 创建统一的 PostgreSQL 连接池。
// Server 和 CodeBuild 迁移命令必须走同一段连接配置，避免两边使用了不同 Schema。
func OpenPool(
	ctx context.Context,
	databaseURL string,
	schema string,
	maxConnections int32,
) (*pgxpool.Pool, error) {
	poolConfig, err := pgxpool.ParseConfig(databaseURL)
	if err != nil {
		return nil, fmt.Errorf("parse database config: %w", err)
	}

	// 限制单个进程的连接数，避免多个 PR 环境把共享 RDS 的连接耗尽。
	poolConfig.MaxConns = maxConnections
	// 每个 PR 使用独立 Schema；public 中仍可以访问 PostgreSQL 公共对象。
	poolConfig.ConnConfig.RuntimeParams["search_path"] = schema + ",public"

	pool, err := pgxpool.NewWithConfig(ctx, poolConfig)
	if err != nil {
		return nil, fmt.Errorf("create database pool: %w", err)
	}
	return pool, nil
}
