#!/usr/bin/env bash

set -euo pipefail

# GitHub Actions 只负责启动并等待共享 CodeBuild 项目。
# 数据库密码由 CodeBuild 自己通过 Service Role 从 Secrets Manager 获取。
required=(
  CODEBUILD_PROJECT_NAME
  PREVIEW_OPERATION
  SOURCE_SHA
  DB_SCHEMA
)
for name in "${required[@]}"; do
  if [[ -z "${!name:-}" ]]; then
    echo "缺少 CodeBuild 调用参数：$name" >&2
    exit 1
  fi
done

if [[ "$PREVIEW_OPERATION" != "migrate" && "$PREVIEW_OPERATION" != "drop-schema" ]]; then
  echo "PREVIEW_OPERATION 只能是 migrate 或 drop-schema" >&2
  exit 1
fi
if [[ ! "$SOURCE_SHA" =~ ^[0-9a-f]{40}$ ]]; then
  echo "SOURCE_SHA 必须是完整的 40 位 Commit SHA" >&2
  exit 1
fi
if [[ ! "$DB_SCHEMA" =~ ^(feature|fix|chore|refactor|docs|test)_[a-z0-9]+(_[a-z0-9]+)*_pr_[1-9][0-9]*$ ]]; then
  echo "DB_SCHEMA 不是允许的 PR 预览 Schema" >&2
  exit 1
fi

overrides="$(jq -nc \
  --arg operation "$PREVIEW_OPERATION" \
  --arg source_sha "$SOURCE_SHA" \
  --arg db_schema "$DB_SCHEMA" \
  '[
    {name:"PREVIEW_OPERATION",value:$operation,type:"PLAINTEXT"},
    {name:"SOURCE_SHA",value:$source_sha,type:"PLAINTEXT"},
    {name:"DB_SCHEMA",value:$db_schema,type:"PLAINTEXT"}
  ]')"

build_id="$(aws codebuild start-build \
  --project-name "$CODEBUILD_PROJECT_NAME" \
  --environment-variables-override "$overrides" \
  --query 'build.id' \
  --output text)"
if [[ -z "$build_id" || "$build_id" == "None" ]]; then
  echo "CodeBuild 没有返回 Build ID" >&2
  exit 1
fi

echo "CodeBuild 已启动：$build_id"

# Workflow 被取消时也尽量停止远程构建，避免 GitHub Job 结束后仍继续操作数据库。
stop_running_build() {
  local reason="$1"
  echo "$reason：$build_id" >&2
  if ! aws codebuild stop-build --id "$build_id" >/dev/null; then
    echo "无法停止 CodeBuild，请在 AWS 控制台检查：$build_id" >&2
  fi
}
trap 'stop_running_build "Workflow 被中断，正在停止 CodeBuild"; exit 130' INT TERM

# 项目最多排队 30 分钟、执行 20 分钟；这里留 10 分钟传播余量，总等待 60 分钟。
for _ in {1..720}; do
  build_json="$(aws codebuild batch-get-builds --ids "$build_id")"
  status="$(jq -r '.builds[0].buildStatus // empty' <<< "$build_json")"
  build_url="$(jq -r '.builds[0].logs.deepLink // empty' <<< "$build_json")"

  case "$status" in
    SUCCEEDED)
      trap - INT TERM
      echo "CodeBuild 执行成功：${build_url:-$build_id}"
      exit 0
      ;;
    FAILED|FAULT|STOPPED|TIMED_OUT)
      trap - INT TERM
      echo "CodeBuild 执行失败，状态：$status" >&2
      if [[ -n "$build_url" ]]; then
        echo "日志：$build_url" >&2
      fi
      jq -r '
        .builds[0].phases[]?
        | select(.phaseStatus == "FAILED" or .phaseStatus == "FAULT" or .phaseStatus == "TIMED_OUT")
        | "\(.phaseType): \(.contexts // [] | map(.message) | join("; "))"
      ' <<< "$build_json" >&2
      exit 1
      ;;
    IN_PROGRESS|'')
      sleep 5
      ;;
    *)
      echo "等待 CodeBuild，当前状态：$status"
      sleep 5
      ;;
  esac
done

trap - INT TERM
stop_running_build "等待 CodeBuild 超过 60 分钟，正在停止构建"
exit 1
