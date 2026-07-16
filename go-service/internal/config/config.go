package config

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/url"
	"os"
	"regexp"
	"strconv"
	"strings"

	"github.com/aws/aws-sdk-go-v2/aws"
	awsconfig "github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/service/secretsmanager"
)

type Config struct {
	Port                   string
	DatabaseURL            string
	DatabaseMaxConnections int32
	DatabaseSchema         string
}

type databaseSecret struct {
	Username string `json:"username"`
	Password string `json:"password"`
	Host     string `json:"host"`
	Port     int    `json:"port"`
	DBName   string `json:"dbname"`
	Database string `json:"database"`
}

// Schema 名只能由小写字母、数字和下划线组成，防止非法 SQL 标识符。
var databaseSchemaPattern = regexp.MustCompile(`^[a-z][a-z0-9_]{0,62}$`)

func Load(ctx context.Context) (Config, error) {
	// 支持从项目根目录或 go-service 目录启动，且不会覆盖终端中显式设置的环境变量。
	for _, path := range []string{".env", "../.env"} {
		if err := loadEnvFile(path); err == nil {
			break
		} else if !errors.Is(err, os.ErrNotExist) {
			return Config{}, fmt.Errorf("load %s: %w", path, err)
		}
	}

	databaseURL := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	if databaseURL == "" {
		// AWS 中不再让 Hono Lambda 读取数据库 Secret，改为由 Go Task 获取。
		var err error
		databaseURL, err = databaseURLFromSecret(ctx)
		if err != nil {
			return Config{}, err
		}
	}

	port := envOrDefault("GO_PORT", "3001")
	maxConnections, err := strconv.Atoi(envOrDefault("GO_DB_MAX_CONNECTIONS", "10"))
	if err != nil || maxConnections < 1 || maxConnections > 100 {
		return Config{}, errors.New("GO_DB_MAX_CONNECTIONS must be between 1 and 100")
	}

	// 当前正式环境默认使用 public，PR 环境传入 pr_123 这样的独立 Schema。
	databaseSchema := envOrDefault("DB_SCHEMA", "public")
	if !databaseSchemaPattern.MatchString(databaseSchema) {
		return Config{}, errors.New("DB_SCHEMA must start with a lowercase letter and contain only lowercase letters, numbers or underscores")
	}

	return Config{
		Port:                   port,
		DatabaseURL:            databaseURL,
		DatabaseMaxConnections: int32(maxConnections),
		DatabaseSchema:         databaseSchema,
	}, nil
}

func databaseURLFromSecret(ctx context.Context) (string, error) {
	secretARN := strings.TrimSpace(os.Getenv("DATABASE_SECRET_ARN"))
	if secretARN == "" {
		return "", errors.New("DATABASE_URL or DATABASE_SECRET_ARN is required")
	}

	// AWS SDK 使用 ECS Task Role 获取权限，代码中不保存 Access Key。
	awsConfiguration, err := awsconfig.LoadDefaultConfig(
		ctx,
		awsconfig.WithRegion(envOrDefault("AWS_REGION", "ap-northeast-1")),
	)
	if err != nil {
		return "", fmt.Errorf("load AWS config: %w", err)
	}

	result, err := secretsmanager.NewFromConfig(awsConfiguration).GetSecretValue(
		ctx,
		&secretsmanager.GetSecretValueInput{SecretId: aws.String(secretARN)},
	)
	if err != nil {
		return "", fmt.Errorf("get database secret: %w", err)
	}
	if result.SecretString == nil {
		return "", errors.New("database secret has no SecretString")
	}

	var secret databaseSecret
	if err := json.Unmarshal([]byte(*result.SecretString), &secret); err != nil {
		return "", errors.New("database secret is not valid JSON")
	}

	host := firstNonEmpty(secret.Host, os.Getenv("DB_HOST"))
	port := secret.Port
	if port == 0 {
		port, err = strconv.Atoi(envOrDefault("DB_PORT", "5432"))
		if err != nil {
			return "", errors.New("DB_PORT must be a number")
		}
	}
	databaseName := firstNonEmpty(secret.DBName, secret.Database, os.Getenv("DB_NAME"))

	if secret.Username == "" || secret.Password == "" || host == "" {
		return "", errors.New("database secret must include username, password and host")
	}
	// 数据库名必须由当前环境明确提供，不能回退到固定名称。
	// 以后每个 PR 临时环境可以使用自己的数据库，避免不同环境误连到同一个库。
	if databaseName == "" {
		return "", errors.New("database secret must include dbname/database or DB_NAME must be set")
	}

	connectionURL := &url.URL{
		Scheme: "postgres",
		User:   url.UserPassword(secret.Username, secret.Password),
		Host:   net.JoinHostPort(host, strconv.Itoa(port)),
		Path:   databaseName,
	}
	query := connectionURL.Query()
	if os.Getenv("DB_SSL") == "true" {
		query.Set("sslmode", "require")
	}
	connectionURL.RawQuery = query.Encode()
	return connectionURL.String(), nil
}

func loadEnvFile(path string) error {
	file, err := os.Open(path)
	if err != nil {
		return err
	}
	defer file.Close()

	scanner := bufio.NewScanner(file)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}

		line = strings.TrimSpace(strings.TrimPrefix(line, "export "))
		key, rawValue, ok := strings.Cut(line, "=")
		if !ok {
			continue
		}

		key = strings.TrimSpace(key)
		if key == "" {
			continue
		}
		if _, exists := os.LookupEnv(key); exists {
			continue
		}

		value, err := parseEnvValue(strings.TrimSpace(rawValue))
		if err != nil {
			return fmt.Errorf("parse %s: %w", key, err)
		}
		if err := os.Setenv(key, value); err != nil {
			return fmt.Errorf("set %s: %w", key, err)
		}
	}
	return scanner.Err()
}

func parseEnvValue(value string) (string, error) {
	if len(value) < 2 {
		return value, nil
	}
	if value[0] == '\'' && value[len(value)-1] == '\'' {
		return value[1 : len(value)-1], nil
	}
	if value[0] == '"' && value[len(value)-1] == '"' {
		return strconv.Unquote(value)
	}
	return value, nil
}

func envOrDefault(key, defaultValue string) string {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		return value
	}
	return defaultValue
}

func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if value = strings.TrimSpace(value); value != "" {
			return value
		}
	}
	return ""
}
