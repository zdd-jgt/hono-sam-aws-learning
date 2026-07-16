package database

import (
	"context"
	"errors"
	"fmt"
	"regexp"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var ErrProtectedSchema = errors.New("protected database schema")

// Schema 必须同时包含受控分支名和 PR 编号，不允许只凭 feature_ 前缀删除其他 Schema。
var previewSchemaPattern = regexp.MustCompile(`^(feature|fix|chore|refactor|docs|test)_[a-z0-9]+(?:_[a-z0-9]+)*_pr_[1-9][0-9]*$`)

// DropPreviewSchema 删除一个 PR 独立 Schema。
// 这里只允许工作流命名规则生成的 Schema，public 和其他业务 Schema 永远拒绝。
func DropPreviewSchema(ctx context.Context, pool *pgxpool.Pool, schema string) error {
	if !isPreviewSchema(schema) {
		return ErrProtectedSchema
	}

	schemaIdentifier := pgx.Identifier{schema}.Sanitize()
	if _, err := pool.Exec(ctx, "DROP SCHEMA IF EXISTS "+schemaIdentifier+" CASCADE"); err != nil {
		return fmt.Errorf("drop schema %s: %w", schema, err)
	}
	return nil
}

func isPreviewSchema(schema string) bool {
	return previewSchemaPattern.MatchString(schema)
}
