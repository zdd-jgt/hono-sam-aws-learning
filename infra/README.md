# PR Preview CDK

这里管理四种 Stack：

- `mode=shared`：一个共享 HTTP API 和一个 Preview Router Lambda。
- `mode=migrations`：一个进入私有子网的共享 CodeBuild migration 项目。
- `mode=pr`：一个 PR 的 Hono Lambda、Go ECS Service、Task Definition、Cloud Map Service 和日志组。
- `mode=go-canary`：可选的正式 Go Canary ECS Service，不接管现有 stable Service。

VPC、私有子网、NAT、RDS、ECS Cluster、ECR 和 Cloud Map Namespace 均作为现有
共享资源导入，不会在每个 PR 中重复创建。`mode=migrations` 会创建 CodeBuild
专用安全组，并给已有数据库安全组增加一条“来源为该安全组、端口 5432”的规则。

## 本地验证

以下命令只生成模板，不部署 AWS：

```bash
npm --prefix infra install
npm --prefix infra run build
npm --prefix infra run synth -- --quiet -c mode=shared
```

CodeBuild migration Stack 需要这些 context：

```txt
vpcId
availabilityZones
privateSubnetIds
privateSubnetRouteTableIds
databaseSecurityGroupId
databaseSecretArn
databaseHost
databaseName
```

它只需要部署一次，示例：

```bash
npm --prefix infra exec -- cdk deploy HonoSamPreviewMigrations \
  --require-approval never \
  --context mode=migrations \
  --context vpcId=vpc-xxxx \
  --context availabilityZones=ap-northeast-1a,ap-northeast-1c \
  --context privateSubnetIds=subnet-xxxx,subnet-yyyy \
  --context privateSubnetRouteTableIds=rtb-xxxx,rtb-yyyy \
  --context databaseSecurityGroupId=sg-database \
  --context databaseSecretArn=arn:aws:secretsmanager:REGION:ACCOUNT:secret:NAME \
  --context databaseHost=example.rds.amazonaws.com \
  --context databaseName=hono_sam_learning
```

这个命令会创建 CodeBuild、IAM Service Role、安全组和 CloudWatch Logs，可能产生
费用并修改数据库安全组。这里只是部署说明，仓库工作流不会自动创建这套共享资源。

PR Stack 还需要这些 CDK context：

```txt
branchName
pullRequestNumber
vpcId
availabilityZones                 逗号分隔，顺序与子网一致
privateSubnetIds                  逗号分隔
privateSubnetRouteTableIds        逗号分隔
lambdaSecurityGroupId
goSecurityGroupId
ecsClusterName
ecrRepositoryName
goImageTag
databaseSecretArn
authSecretArn                         管理员登录 Secret ARN
databaseHost
databaseName
cloudMapNamespaceId
cloudMapNamespaceName
```

示例只用于 `synth`，真实值以后由 GitHub Environment Variables/Secrets 传入，禁止写进仓库：

```bash
npm --prefix infra run synth -- --quiet \
  -c mode=pr \
  -c branchName=feature-20260711 \
  -c pullRequestNumber=101 \
  -c vpcId=vpc-xxxx \
  -c availabilityZones=ap-northeast-1a,ap-northeast-1c \
  -c privateSubnetIds=subnet-xxxx,subnet-yyyy \
  -c privateSubnetRouteTableIds=rtb-xxxx,rtb-xxxx \
  -c lambdaSecurityGroupId=sg-xxxx \
  -c goSecurityGroupId=sg-yyyy \
  -c ecsClusterName=hono-sam-cluster \
  -c ecrRepositoryName=hono-sam-go-service \
  -c goImageTag=pr-101 \
  -c databaseSecretArn=arn:aws:secretsmanager:REGION:ACCOUNT:secret:NAME \
  -c authSecretArn=arn:aws:secretsmanager:REGION:ACCOUNT:secret:AUTH_NAME \
  -c databaseHost=example.rds.amazonaws.com \
  -c databaseName=hono_sam_learning \
  -c cloudMapNamespaceId=ns-xxxx \
  -c cloudMapNamespaceName=hono-sam.internal
```

## GitHub 自动部署

- `_preview-deploy.yml` 构建并推送 PR Go 镜像，然后执行这个 PR Stack。
- 数据库 migration 由共享 CodeBuild 项目在私有子网中执行。
- Cloudflare 每个 PR 创建一个独立 Pages 项目。
- `_preview-destroy.yml` 先用 CodeBuild 删除数据库 Schema，再删除 Stack、镜像和
  Pages 项目。

GitHub OIDC、IAM Role、Environment Variables/Secrets、共享 Router Stack 和共享
CodeBuild Stack 必须由用户配置完成后，自动部署才能真正运行。

## 正式 Go Canary Stack

`mode=go-canary` 只新增 `hono-sam-go-canary` ECS Service、Task Definition、
Cloud Map Service、一周日志组和最小 Secret 读取角色。它引用现有
VPC、私有子网、ECS Cluster、ECR、Go 安全组、RDS Secret 和 Cloud Map
Namespace。

下面命令只生成模板，示例 ID 不能用于真实部署：

```bash
npm --prefix infra run synth -- --quiet \
  -c mode=go-canary \
  -c vpcId=vpc-00000000000000000 \
  -c availabilityZones=ap-northeast-1a,ap-northeast-1c \
  -c privateSubnetIds=subnet-00000000000000001,subnet-00000000000000002 \
  -c privateSubnetRouteTableIds=rtb-00000000000000001,rtb-00000000000000002 \
  -c goSecurityGroupId=sg-00000000000000000 \
  -c ecsClusterName=hono-sam-cluster \
  -c ecrRepositoryName=hono-sam-go-service \
  -c goImageTag=canary-example-sha \
  -c databaseSecretArn=arn:aws:secretsmanager:ap-northeast-1:123456789012:secret:example-AbCd12 \
  -c databaseHost=example.rds.amazonaws.com \
  -c databaseName=hono_sam_learning \
  -c cloudMapNamespaceId=ns-00000000000000000 \
  -c cloudMapNamespaceName=hono-sam.internal \
  -c desiredCount=0
```

`desiredCount=0` 用于先检查 CloudFormation 模板；要运行 Canary 才改为
`1`，此时会产生 Fargate 费用。真实 `cdk deploy` 之前还必须确认 IAM
权限、共享资源 ID 和数据库 migration 兼容性。
