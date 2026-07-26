# 第一阶段：编译 Go 程序
FROM golang:1.26-alpine AS builder

WORKDIR /src

# 先下载依赖，提高后续构建的缓存命中率
COPY go.mod go.sum ./
RUN go mod download

COPY . .

# 编译为 Linux 静态程序，方便在精简镜像中运行
RUN CGO_ENABLED=0 GOOS=linux go build \
    -trimpath \
    -ldflags="-s -w" \
    -o /out/go-service \
    ./cmd/server
RUN CGO_ENABLED=0 GOOS=linux go build \
    -trimpath \
    -ldflags="-s -w" \
    -o /out/go-migrate \
    ./cmd/migrate
RUN CGO_ENABLED=0 GOOS=linux go build \
    -trimpath \
    -ldflags="-s -w" \
    -o /out/go-drop-schema \
    ./cmd/drop-schema

# 第二阶段：只保留运行程序需要的内容
FROM alpine:3.22

# ca-certificates 用于访问 AWS Secrets Manager 等 HTTPS 服务
RUN apk add --no-cache ca-certificates \
    && addgroup -S app \
    && adduser -S -G app app

WORKDIR /app

COPY --from=builder /out/go-service ./go-service
COPY --from=builder /out/go-migrate ./go-migrate
COPY --from=builder /out/go-drop-schema ./go-drop-schema

RUN chown app:app ./go-service ./go-migrate ./go-drop-schema

# 不使用 root 用户运行服务
USER app

ENV GO_PORT=8080

EXPOSE 8080

# 本地 Docker 健康检查；后续 ECS Task 还会单独配置健康检查
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -qO- http://127.0.0.1:8080/internal/health >/dev/null || exit 1

# ECS Service 默认运行长期服务；PR 工作流可覆盖 command，启动一次性迁移或清理任务。
CMD ["./go-service"]
