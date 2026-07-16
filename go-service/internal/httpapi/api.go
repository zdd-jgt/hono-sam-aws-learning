package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/zdd-jgt/hono-sam-aws-learning/go-service/internal/profile"
)

const maxRequestBodyBytes = 1 << 20

// DataRepository 描述 Go 数据服务需要的数据库能力。
// HTTP 层只依赖接口，测试时可以替换成内存中的假实现。
type DataRepository interface {
	Ping(ctx context.Context) error
	List(ctx context.Context) ([]profile.Profile, error)
	Get(ctx context.Context, id int64) (profile.Profile, error)
	Create(ctx context.Context, input profile.CreateInput) (profile.Profile, error)
	UpsertGitHub(ctx context.Context, input profile.CreateInput) (profile.Profile, error)
	Update(ctx context.Context, id int64, input profile.UpdateInput) (profile.Profile, error)
	Delete(ctx context.Context, id int64) (profile.Profile, error)
	SetIntroduction(ctx context.Context, id int64, introduction string) (profile.Profile, error)
}

type API struct {
	repository DataRepository
}

func New(repository DataRepository) http.Handler {
	api := &API{repository: repository}
	mux := http.NewServeMux()

	// 所有数据路由都放在 /internal 下，后续只允许 Hono Lambda 的安全组访问。
	mux.HandleFunc("GET /internal/health", api.handleHealth)
	mux.HandleFunc("GET /internal/ready", api.handleReady)
	mux.HandleFunc("GET /internal/profiles", api.handleListProfiles)
	mux.HandleFunc("POST /internal/profiles", api.handleCreateProfile)
	mux.HandleFunc("POST /internal/profiles/upsert", api.handleUpsertProfile)
	mux.HandleFunc("GET /internal/profiles/{id}", api.handleGetProfile)
	mux.HandleFunc("PATCH /internal/profiles/{id}", api.handleUpdateProfile)
	mux.HandleFunc("DELETE /internal/profiles/{id}", api.handleDeleteProfile)
	mux.HandleFunc("POST /internal/profiles/{id}/introduction", api.handleGenerateIntroduction)

	return api.recoverPanic(mux)
}

func (api *API) handleHealth(w http.ResponseWriter, _ *http.Request) {
	// 这是进程存活检查，不执行数据库查询，避免数据库短暂波动导致 ECS 不断重启容器。
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "service": "go-data-service"})
}

func (api *API) handleReady(w http.ResponseWriter, r *http.Request) {
	// readiness 单独检查数据库；失败时不泄露连接地址或数据库错误细节。
	if err := api.repository.Ping(r.Context()); err != nil {
		slog.Error("database readiness check failed", "error", err)
		writeJSON(w, http.StatusServiceUnavailable, map[string]any{
			"ok": false, "service": "go-data-service", "database": "unavailable",
		})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok": true, "service": "go-data-service", "database": "ready",
	})
}

func (api *API) handleListProfiles(w http.ResponseWriter, r *http.Request) {
	profiles, err := api.repository.List(r.Context())
	if err != nil {
		api.handleDatabaseError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, profiles)
}

func (api *API) handleGetProfile(w http.ResponseWriter, r *http.Request) {
	id, ok := parseID(w, r)
	if !ok {
		return
	}

	result, err := api.repository.Get(r.Context(), id)
	if err != nil {
		api.handleDatabaseError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, result)
}

func (api *API) handleCreateProfile(w http.ResponseWriter, r *http.Request) {
	input, ok := decodeCreateInput(w, r)
	if !ok {
		return
	}

	created, err := api.repository.Create(r.Context(), input)
	if err != nil {
		api.handleDatabaseError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, created)
}

func (api *API) handleUpsertProfile(w http.ResponseWriter, r *http.Request) {
	input, ok := decodeCreateInput(w, r)
	if !ok {
		return
	}

	saved, err := api.repository.UpsertGitHub(r.Context(), input)
	if err != nil {
		api.handleDatabaseError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, saved)
}

func (api *API) handleUpdateProfile(w http.ResponseWriter, r *http.Request) {
	id, ok := parseID(w, r)
	if !ok {
		return
	}

	var body map[string]json.RawMessage
	if err := decodeJSON(w, r, &body); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	var input profile.UpdateInput
	allowed := map[string]*profile.OptionalString{
		"login":     &input.Login,
		"name":      &input.Name,
		"avatarUrl": &input.AvatarURL,
		"htmlUrl":   &input.HTMLURL,
	}
	for field, raw := range body {
		update, exists := allowed[field]
		if !exists {
			writeError(w, http.StatusBadRequest, fmt.Sprintf("unknown field %q", field))
			return
		}
		value, err := decodeNullableString(raw)
		if err != nil {
			writeError(w, http.StatusBadRequest, fmt.Sprintf("%s must be a string or null", field))
			return
		}
		update.Set = true
		update.Value = value
	}

	updated, err := api.repository.Update(r.Context(), id, input)
	if err != nil {
		if strings.Contains(err.Error(), "cannot be null") {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		api.handleDatabaseError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, updated)
}

func (api *API) handleDeleteProfile(w http.ResponseWriter, r *http.Request) {
	id, ok := parseID(w, r)
	if !ok {
		return
	}

	deleted, err := api.repository.Delete(r.Context(), id)
	if err != nil {
		api.handleDatabaseError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"deleted": true, "profile": deleted})
}

func (api *API) handleGenerateIntroduction(w http.ResponseWriter, r *http.Request) {
	id, ok := parseID(w, r)
	if !ok {
		return
	}

	current, err := api.repository.Get(r.Context(), id)
	if err != nil {
		api.handleDatabaseError(w, err)
		return
	}

	updated, err := api.repository.SetIntroduction(
		r.Context(),
		id,
		profile.BuildIntroduction(current.Login),
	)
	if err != nil {
		api.handleDatabaseError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, updated)
}

func decodeCreateInput(w http.ResponseWriter, r *http.Request) (profile.CreateInput, bool) {
	var body struct {
		GitHubID  int64   `json:"githubId"`
		Login     string  `json:"login"`
		Name      *string `json:"name"`
		AvatarURL *string `json:"avatarUrl"`
		HTMLURL   *string `json:"htmlUrl"`
	}
	if err := decodeJSON(w, r, &body); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return profile.CreateInput{}, false
	}
	if body.GitHubID == 0 || strings.TrimSpace(body.Login) == "" {
		writeError(w, http.StatusBadRequest, "githubId and login are required")
		return profile.CreateInput{}, false
	}

	return profile.CreateInput{
		GitHubID:  body.GitHubID,
		Login:     strings.TrimSpace(body.Login),
		Name:      body.Name,
		AvatarURL: body.AvatarURL,
		HTMLURL:   body.HTMLURL,
	}, true
}

func (api *API) handleDatabaseError(w http.ResponseWriter, err error) {
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "profile not found")
		return
	}

	var pgError *pgconn.PgError
	if errors.As(err, &pgError) && pgError.Code == "23505" {
		writeError(w, http.StatusConflict, "profile already exists")
		return
	}

	// 详细数据库错误只写服务端日志，响应中不泄露连接信息和 SQL。
	slog.Error("database request failed", "error", err)
	writeError(w, http.StatusInternalServerError, "database request failed")
}

func (api *API) recoverPanic(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if recovered := recover(); recovered != nil {
				slog.Error("request panicked", "error", recovered, "path", r.URL.Path)
				writeError(w, http.StatusInternalServerError, "internal server error")
			}
		}()
		next.ServeHTTP(w, r)
	})
}

func parseID(w http.ResponseWriter, r *http.Request) (int64, bool) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeError(w, http.StatusBadRequest, "id must be a number")
		return 0, false
	}
	return id, true
}

func decodeJSON(w http.ResponseWriter, r *http.Request, destination any) error {
	r.Body = http.MaxBytesReader(w, r.Body, maxRequestBodyBytes)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()

	if err := decoder.Decode(destination); err != nil {
		return fmt.Errorf("invalid JSON body: %w", err)
	}
	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		return errors.New("request body must contain one JSON value")
	}
	return nil
}

func decodeNullableString(raw json.RawMessage) (*string, error) {
	if string(raw) == "null" {
		return nil, nil
	}
	var value string
	if err := json.Unmarshal(raw, &value); err != nil {
		return nil, err
	}
	return &value, nil
}

func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, map[string]string{"error": message})
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(value); err != nil {
		slog.Error("write JSON response failed", "error", err)
	}
}
