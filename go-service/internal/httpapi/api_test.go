package httpapi_test

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/zdd-jgt/hono-sam-aws-learning/go-service/internal/httpapi"
	"github.com/zdd-jgt/hono-sam-aws-learning/go-service/internal/profile"
)

// fakeRepository 让 HTTP 测试不依赖真实 PostgreSQL。
// 这里重点验证路由契约，真正的 SQL 由后续数据库集成测试覆盖。
type fakeRepository struct {
	current           profile.Profile
	savedIntroduction string
	pingError         error
}

func (repository *fakeRepository) Ping(_ context.Context) error {
	return repository.pingError
}

func (repository *fakeRepository) List(_ context.Context) ([]profile.Profile, error) {
	return []profile.Profile{repository.current}, nil
}

func (repository *fakeRepository) Get(_ context.Context, _ int64) (profile.Profile, error) {
	return repository.current, nil
}

func (repository *fakeRepository) Create(_ context.Context, input profile.CreateInput) (profile.Profile, error) {
	repository.current = profile.Profile{ID: 1, GitHubID: input.GitHubID, Login: input.Login}
	return repository.current, nil
}

func (repository *fakeRepository) UpsertGitHub(_ context.Context, input profile.CreateInput) (profile.Profile, error) {
	return repository.Create(context.Background(), input)
}

func (repository *fakeRepository) Update(_ context.Context, _ int64, _ profile.UpdateInput) (profile.Profile, error) {
	return repository.current, nil
}

func (repository *fakeRepository) Delete(_ context.Context, _ int64) (profile.Profile, error) {
	return repository.current, nil
}

func (repository *fakeRepository) SetIntroduction(_ context.Context, _ int64, introduction string) (profile.Profile, error) {
	repository.savedIntroduction = introduction
	repository.current.Introduction = &introduction
	return repository.current, nil
}

func TestInternalHealth(t *testing.T) {
	handler := httpapi.New(&fakeRepository{})
	request := httptest.NewRequest(http.MethodGet, "/internal/health", nil)
	response := httptest.NewRecorder()

	handler.ServeHTTP(response, request)

	if response.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d", response.Code, http.StatusOK)
	}
}

func TestInternalReady(t *testing.T) {
	handler := httpapi.New(&fakeRepository{})
	request := httptest.NewRequest(http.MethodGet, "/internal/ready", nil)
	response := httptest.NewRecorder()

	handler.ServeHTTP(response, request)

	if response.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d", response.Code, http.StatusOK)
	}
}

func TestInternalReadyWhenDatabaseIsUnavailable(t *testing.T) {
	handler := httpapi.New(&fakeRepository{pingError: errors.New("database unavailable")})
	request := httptest.NewRequest(http.MethodGet, "/internal/ready", nil)
	response := httptest.NewRecorder()

	handler.ServeHTTP(response, request)

	if response.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want %d", response.Code, http.StatusServiceUnavailable)
	}
}

func TestListProfiles(t *testing.T) {
	repository := &fakeRepository{current: profile.Profile{ID: 1, Login: "octocat"}}
	handler := httpapi.New(repository)
	request := httptest.NewRequest(http.MethodGet, "/internal/profiles", nil)
	response := httptest.NewRecorder()

	handler.ServeHTTP(response, request)

	if response.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d", response.Code, http.StatusOK)
	}
}

func TestGenerateIntroduction(t *testing.T) {
	repository := &fakeRepository{current: profile.Profile{ID: 1, Login: "octocat"}}
	handler := httpapi.New(repository)
	request := httptest.NewRequest(http.MethodPost, "/internal/profiles/1/introduction", nil)
	response := httptest.NewRecorder()

	handler.ServeHTTP(response, request)

	if response.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d", response.Code, http.StatusOK)
	}
	if repository.savedIntroduction != profile.BuildIntroduction("octocat") {
		t.Fatalf("saved introduction = %q", repository.savedIntroduction)
	}

	var body profile.Profile
	if err := json.NewDecoder(response.Body).Decode(&body); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if body.Introduction == nil || *body.Introduction != repository.savedIntroduction {
		t.Fatalf("response introduction = %v", body.Introduction)
	}
}

func TestPublicRoutesAreNotExposed(t *testing.T) {
	handler := httpapi.New(&fakeRepository{})
	for _, path := range []string{"/", "/health", "/ready", "/profiles", "/github/ping"} {
		request := httptest.NewRequest(http.MethodGet, path, nil)
		response := httptest.NewRecorder()

		handler.ServeHTTP(response, request)

		if response.Code != http.StatusNotFound {
			t.Fatalf("GET %s status = %d, want %d", path, response.Code, http.StatusNotFound)
		}
	}
}
