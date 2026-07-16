# PR Preview CDK（准备阶段）

这里管理两种 Stack：

- `mode=shared`：一个共享 HTTP API 和一个 Preview Router Lambda。
- `mode=pr`：一个 PR 的 Hono Lambda、Go ECS Service、Task Definition、Cloud Map Service 和日志组。

VPC、私有子网、NAT、RDS、ECS Cluster、ECR、Cloud Map Namespace 和安全组均作为现有共享资源导入，不会在每个 PR 中重复创建。

## 本地验证

以下命令只生成模板，不部署 AWS：

```bash
npm --prefix infra install
npm --prefix infra run build
npm --prefix infra run synth -- --quiet -c mode=shared
```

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
  -c databaseHost=example.rds.amazonaws.com \
  -c databaseName=hono_sam_learning \
  -c cloudMapNamespaceId=ns-xxxx \
  -c cloudMapNamespaceName=hono-sam.internal
```

## 尚未接通的部分

- GitHub OIDC 和最小权限 IAM Role。
- VPC CodeBuild 数据库迁移项目。
- ECR PR 镜像构建和推送。
- Cloudflare Pages 部署变量写入。
- PR comment、关闭时销毁 Stack/Schema、定时兜底清理。

这些部分未完成前，不要给 `.github/workflows/pr-preview.yml` 增加自动部署步骤。
