package config

import (
	"context"
	"strings"
	"testing"
)

func TestLoadUsesPublicSchemaByDefault(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://app_user:app_password@localhost:5432/hono_sam_learning")
	t.Setenv("DB_SCHEMA", "")

	configuration, err := Load(context.Background())
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if configuration.DatabaseSchema != "public" {
		t.Fatalf("DatabaseSchema = %q, want public", configuration.DatabaseSchema)
	}
}

func TestLoadAcceptsPullRequestSchema(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://app_user:app_password@localhost:5432/hono_sam_learning")
	t.Setenv("DB_SCHEMA", "pr_123")

	configuration, err := Load(context.Background())
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if configuration.DatabaseSchema != "pr_123" {
		t.Fatalf("DatabaseSchema = %q, want pr_123", configuration.DatabaseSchema)
	}
}

func TestLoadRejectsUnsafeSchema(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://app_user:app_password@localhost:5432/hono_sam_learning")
	t.Setenv("DB_SCHEMA", `pr_123";DROP SCHEMA public;--`)

	_, err := Load(context.Background())
	if err == nil || !strings.Contains(err.Error(), "DB_SCHEMA") {
		t.Fatalf("Load() error = %v, want DB_SCHEMA validation error", err)
	}
}
