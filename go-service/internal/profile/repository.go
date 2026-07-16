package profile

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Profile 是 Go 数据服务对外返回的统一用户结构。
// JSON 字段继续使用 camelCase，保证 Hono 和前端不需要修改数据格式。
type Profile struct {
	ID           int64     `json:"id"`
	GitHubID     int64     `json:"githubId"`
	Login        string    `json:"login"`
	Name         *string   `json:"name"`
	AvatarURL    *string   `json:"avatarUrl"`
	HTMLURL      *string   `json:"htmlUrl"`
	Introduction *string   `json:"introduction"`
	CreatedAt    time.Time `json:"createdAt"`
	UpdatedAt    time.Time `json:"updatedAt"`
}

type CreateInput struct {
	GitHubID  int64
	Login     string
	Name      *string
	AvatarURL *string
	HTMLURL   *string
}

// OptionalString 用 Set 区分“没有传字段”和“明确传 null”。
// 这让 PATCH 可以把 name、avatarUrl 等字段真正更新为 NULL。
type OptionalString struct {
	Set   bool
	Value *string
}

type UpdateInput struct {
	Login     OptionalString
	Name      OptionalString
	AvatarURL OptionalString
	HTMLURL   OptionalString
}

type Repository struct {
	pool *pgxpool.Pool
}

const returningColumns = `
	id, github_id, login, name, avatar_url, html_url, introduction, created_at, updated_at`

func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

// Ping 用于 readiness 检查，确认当前任务仍能访问 PostgreSQL。
func (r *Repository) Ping(ctx context.Context) error {
	return r.pool.Ping(ctx)
}

func (r *Repository) List(ctx context.Context) ([]Profile, error) {
	rows, err := r.pool.Query(ctx, `SELECT `+returningColumns+` FROM github_profiles ORDER BY id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	profiles, err := pgx.CollectRows(rows, pgx.RowToStructByPos[Profile])
	if err != nil {
		return nil, err
	}
	if profiles == nil {
		profiles = []Profile{}
	}
	return profiles, nil
}

func (r *Repository) Get(ctx context.Context, id int64) (Profile, error) {
	return scanProfile(r.pool.QueryRow(ctx,
		`SELECT `+returningColumns+` FROM github_profiles WHERE id = $1`, id,
	))
}

func (r *Repository) Create(ctx context.Context, input CreateInput) (Profile, error) {
	return scanProfile(r.pool.QueryRow(ctx, `
		INSERT INTO github_profiles (github_id, login, name, avatar_url, html_url)
		VALUES ($1, $2, $3, $4, $5)
		RETURNING `+returningColumns,
		input.GitHubID, input.Login, input.Name, input.AvatarURL, input.HTMLURL,
	))
}

// UpsertGitHub 根据 github_id 插入或更新资料。
// GitHub Token 只由 Hono 用于调用 GitHub，不会传给 Go，更不会保存到数据库。
func (r *Repository) UpsertGitHub(ctx context.Context, input CreateInput) (Profile, error) {
	return scanProfile(r.pool.QueryRow(ctx, `
		INSERT INTO github_profiles (github_id, login, name, avatar_url, html_url, updated_at)
		VALUES ($1, $2, $3, $4, $5, NOW())
		ON CONFLICT (github_id) DO UPDATE SET
			login = EXCLUDED.login,
			name = EXCLUDED.name,
			avatar_url = EXCLUDED.avatar_url,
			html_url = EXCLUDED.html_url,
			updated_at = NOW()
		RETURNING `+returningColumns,
		input.GitHubID, input.Login, input.Name, input.AvatarURL, input.HTMLURL,
	))
}

func (r *Repository) Update(ctx context.Context, id int64, input UpdateInput) (Profile, error) {
	sets := []string{"updated_at = NOW()"}
	args := []any{id}

	// 列名来自代码中的固定字符串，用户输入只会进入参数，避免 SQL 注入。
	add := func(column string, update OptionalString, nullable bool) error {
		if !update.Set {
			return nil
		}
		if update.Value == nil && !nullable {
			return fmt.Errorf("%s cannot be null", column)
		}
		args = append(args, update.Value)
		sets = append(sets, fmt.Sprintf("%s = $%d", column, len(args)))
		return nil
	}

	if err := add("login", input.Login, false); err != nil {
		return Profile{}, err
	}
	if err := add("name", input.Name, true); err != nil {
		return Profile{}, err
	}
	if err := add("avatar_url", input.AvatarURL, true); err != nil {
		return Profile{}, err
	}
	if err := add("html_url", input.HTMLURL, true); err != nil {
		return Profile{}, err
	}

	query := `UPDATE github_profiles SET ` + strings.Join(sets, ", ") +
		` WHERE id = $1 RETURNING ` + returningColumns
	return scanProfile(r.pool.QueryRow(ctx, query, args...))
}

func (r *Repository) Delete(ctx context.Context, id int64) (Profile, error) {
	return scanProfile(r.pool.QueryRow(ctx,
		`DELETE FROM github_profiles WHERE id = $1 RETURNING `+returningColumns, id,
	))
}

func (r *Repository) SetIntroduction(ctx context.Context, id int64, introduction string) (Profile, error) {
	return scanProfile(r.pool.QueryRow(ctx, `
		UPDATE github_profiles
		SET introduction = $2, updated_at = NOW()
		WHERE id = $1
		RETURNING `+returningColumns,
		id, introduction,
	))
}

func scanProfile(row pgx.Row) (Profile, error) {
	var profile Profile
	err := row.Scan(
		&profile.ID,
		&profile.GitHubID,
		&profile.Login,
		&profile.Name,
		&profile.AvatarURL,
		&profile.HTMLURL,
		&profile.Introduction,
		&profile.CreatedAt,
		&profile.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return Profile{}, pgx.ErrNoRows
	}
	return profile, err
}
