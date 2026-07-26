#!/usr/bin/env bash

set -euo pipefail

# 在已有 ECS Cluster 和私有子网中运行一次性任务。数据库密码仍由 Task Role 从
# Secrets Manager 获取，GitHub Actions 只传递非敏感的 Schema 和网络配置。
required=(
  ECS_CLUSTER_NAME
  MIGRATION_TASK_DEFINITION_ARN
  PREVIEW_OPERATION
  DB_SCHEMA
  PRIVATE_SUBNET_IDS
  GO_SECURITY_GROUP_ID
)
for name in "${required[@]}"; do
  if [[ -z "${!name:-}" ]]; then
    echo "缺少 ECS migration 调用参数：$name" >&2
    exit 1
  fi
done

if [[ "$PREVIEW_OPERATION" != "migrate" && "$PREVIEW_OPERATION" != "drop-schema" ]]; then
  echo "PREVIEW_OPERATION 只能是 migrate 或 drop-schema" >&2
  exit 1
fi
if [[ ! "$MIGRATION_TASK_DEFINITION_ARN" =~ ^arn:aws:ecs:[a-z0-9-]+:[0-9]{12}:task-definition/hono-sam-(preview|pr-[1-9][0-9]*)-migration[^:]*:[1-9][0-9]*$ ]]; then
  echo "MIGRATION_TASK_DEFINITION_ARN 不是允许的预览迁移 TaskDefinition" >&2
  exit 1
fi
if [[ ! "$DB_SCHEMA" =~ ^(feature|fix|chore|refactor|docs|test)_[a-z0-9]+(_[a-z0-9]+)*_pr_[1-9][0-9]*$ ]]; then
  echo "DB_SCHEMA 不是允许的 PR 预览 Schema" >&2
  exit 1
fi

command_name="./go-migrate"
environment="$(jq -nc --arg schema "$DB_SCHEMA" \
  '[{name:"DB_SCHEMA",value:$schema}]')"
if [[ "$PREVIEW_OPERATION" == "drop-schema" ]]; then
  command_name="./go-drop-schema"
  environment="$(jq -nc --arg schema "$DB_SCHEMA" \
    '[{name:"DB_SCHEMA",value:$schema},{name:"ALLOW_DROP_SCHEMA",value:$schema}]')"
fi

overrides="$(jq -nc \
  --arg command "$command_name" \
  --argjson environment "$environment" \
  '{containerOverrides:[{name:"migration",command:[$command],environment:$environment}]}')"
network_configuration="$(jq -nc \
  --arg subnet_ids "$PRIVATE_SUBNET_IDS" \
  --arg security_group_id "$GO_SECURITY_GROUP_ID" \
  '{
    awsvpcConfiguration: {
      subnets: ($subnet_ids | split(",") | map(gsub("^\\s+|\\s+$"; "")) | map(select(length > 0))),
      securityGroups: [$security_group_id],
      assignPublicIp: "DISABLED"
    }
  }')"

run_result="$(aws ecs run-task \
  --cluster "$ECS_CLUSTER_NAME" \
  --task-definition "$MIGRATION_TASK_DEFINITION_ARN" \
  --launch-type FARGATE \
  --count 1 \
  --network-configuration "$network_configuration" \
  --overrides "$overrides")"

failures="$(jq -c '.failures // []' <<< "$run_result")"
if [[ "$(jq 'length' <<< "$failures")" != "0" ]]; then
  echo "ECS 拒绝启动 migration 任务：$failures" >&2
  exit 1
fi

task_arn="$(jq -r '.tasks[0].taskArn // empty' <<< "$run_result")"
if [[ -z "$task_arn" ]]; then
  echo "ECS 没有返回 Task ARN" >&2
  exit 1
fi
echo "ECS migration 任务已启动：$task_arn"

stop_running_task() {
  local reason="$1"
  echo "$reason：$task_arn" >&2
  aws ecs stop-task \
    --cluster "$ECS_CLUSTER_NAME" \
    --task "$task_arn" \
    --reason "$reason" >/dev/null || true
}
trap 'stop_running_task "GitHub workflow interrupted"; exit 130' INT TERM

for _ in {1..720}; do
  task_json="$(aws ecs describe-tasks \
    --cluster "$ECS_CLUSTER_NAME" \
    --tasks "$task_arn")"
  last_status="$(jq -r '.tasks[0].lastStatus // empty' <<< "$task_json")"

  if [[ "$last_status" == "STOPPED" ]]; then
    trap - INT TERM
    exit_code="$(jq -r '.tasks[0].containers[] | select(.name == "migration") | .exitCode // empty' <<< "$task_json")"
    reason="$(jq -r '.tasks[0].containers[] | select(.name == "migration") | .reason // empty' <<< "$task_json")"
    stopped_reason="$(jq -r '.tasks[0].stoppedReason // empty' <<< "$task_json")"
    if [[ "$exit_code" == "0" ]]; then
      echo "ECS migration 执行成功：$task_arn"
      exit 0
    fi
    echo "ECS migration 执行失败，exitCode=${exit_code:-unknown}" >&2
    [[ -n "$reason" ]] && echo "容器原因：$reason" >&2
    [[ -n "$stopped_reason" ]] && echo "任务原因：$stopped_reason" >&2
    exit 1
  fi

  echo "等待 ECS migration，当前状态：${last_status:-UNKNOWN}"
  sleep 5
done

trap - INT TERM
stop_running_task "Migration timeout after 60 minutes"
exit 1
