package main

import (
	"context"
	"log/slog"
	"os"
	"os/signal"
	"syscall"

	"github.com/zdd-jgt/hono-sam-aws-learning/go-service/internal/config"
	"github.com/zdd-jgt/hono-sam-aws-learning/go-service/internal/database"
)

// migrate 是给 ECS Fargate 一次性迁移任务使用的命令：执行成功后进程立即退出。
// 示例：DB_SCHEMA=feature_20260711_pr_101 go run ./cmd/migrate
func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	configuration, err := config.Load(ctx)
	if err != nil {
		slog.Error("load migration configuration", "error", err)
		os.Exit(1)
	}

	pool, err := database.OpenPool(
		ctx,
		configuration.DatabaseURL,
		configuration.DatabaseSchema,
		configuration.DatabaseMaxConnections,
	)
	if err != nil {
		slog.Error("open migration database", "error", err)
		os.Exit(1)
	}
	defer pool.Close()

	if err := database.EnsureSchema(ctx, pool, configuration.DatabaseSchema); err != nil {
		slog.Error("apply database migrations", "error", err)
		os.Exit(1)
	}

	// 日志只输出 Schema 名，不输出数据库地址、账号或密码。
	slog.Info("database migrations completed", "schema", configuration.DatabaseSchema)
}
