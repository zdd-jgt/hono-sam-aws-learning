package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/zdd-jgt/hono-sam-aws-learning/go-service/internal/config"
	"github.com/zdd-jgt/hono-sam-aws-learning/go-service/internal/database"
	"github.com/zdd-jgt/hono-sam-aws-learning/go-service/internal/httpapi"
	"github.com/zdd-jgt/hono-sam-aws-learning/go-service/internal/profile"
)

func main() {
	if err := run(); err != nil {
		slog.Error("Go service stopped", "error", err)
		os.Exit(1)
	}
}

func run() error {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	configuration, err := config.Load(ctx)
	if err != nil {
		return err
	}

	pool, err := database.OpenPool(
		ctx,
		configuration.DatabaseURL,
		configuration.DatabaseSchema,
		configuration.DatabaseMaxConnections,
	)
	if err != nil {
		return err
	}
	defer pool.Close()

	// 云上 migration 由 VPC 内的 CodeBuild 在发布 ECS Service 前执行。
	// 长期运行的服务只处理请求，避免每次 Task 重启都尝试修改数据库结构。

	repository := profile.NewRepository(pool)
	server := &http.Server{
		Addr:              ":" + configuration.Port,
		Handler:           httpapi.New(repository),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      20 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	serverErrors := make(chan error, 1)
	go func() {
		slog.Info("Go data service is running", "url", "http://localhost:"+configuration.Port)
		serverErrors <- server.ListenAndServe()
	}()

	select {
	case <-ctx.Done():
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		return server.Shutdown(shutdownCtx)
	case err := <-serverErrors:
		if errors.Is(err, http.ErrServerClosed) {
			return nil
		}
		return err
	}
}
