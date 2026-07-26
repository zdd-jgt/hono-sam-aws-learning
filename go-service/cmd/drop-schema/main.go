package main

import (
	"context"
	"errors"
	"log/slog"
	"os"
	"os/signal"
	"strings"
	"syscall"

	"github.com/zdd-jgt/hono-sam-aws-learning/go-service/internal/config"
	"github.com/zdd-jgt/hono-sam-aws-learning/go-service/internal/database"
)

// drop-schema 只供 PR 关闭后的可信 ECS Fargate 一次性清理任务使用。
// 必须显式传入与 DB_SCHEMA 完全相同的 ALLOW_DROP_SCHEMA，避免误删正式 Schema。
func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	configuration, err := config.Load(ctx)
	if err != nil {
		slog.Error("load schema cleanup configuration", "error", err)
		os.Exit(1)
	}

	allowedSchema := strings.TrimSpace(os.Getenv("ALLOW_DROP_SCHEMA"))
	if allowedSchema == "" || allowedSchema != configuration.DatabaseSchema {
		slog.Error("schema cleanup confirmation does not match DB_SCHEMA")
		os.Exit(1)
	}
	if configuration.DatabaseSchema == "public" {
		slog.Error("refusing to drop the public schema")
		os.Exit(1)
	}

	pool, err := database.OpenPool(
		ctx,
		configuration.DatabaseURL,
		configuration.DatabaseSchema,
		configuration.DatabaseMaxConnections,
	)
	if err != nil {
		slog.Error("open schema cleanup database", "error", err)
		os.Exit(1)
	}
	defer pool.Close()

	if err := database.DropPreviewSchema(ctx, pool, configuration.DatabaseSchema); err != nil {
		if errors.Is(err, database.ErrProtectedSchema) {
			slog.Error("refusing to drop a protected schema")
		} else {
			slog.Error("drop preview schema", "error", err)
		}
		os.Exit(1)
	}

	slog.Info("preview database schema removed", "schema", configuration.DatabaseSchema)
}
