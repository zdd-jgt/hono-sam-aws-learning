import * as cdk from 'aws-cdk-lib'
import * as codebuild from 'aws-cdk-lib/aws-codebuild'
import * as ec2 from 'aws-cdk-lib/aws-ec2'
import * as logs from 'aws-cdk-lib/aws-logs'
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager'
import type { Construct } from 'constructs'

export interface PreviewMigrationStackProps extends cdk.StackProps {
  vpcId: string
  availabilityZones: string[]
  privateSubnetIds: string[]
  privateSubnetRouteTableIds: string[]
  databaseSecurityGroupId: string
  databaseSecretArn: string
  databaseHost: string
  databaseName: string
  repositoryUrl: string
}

export class PreviewMigrationStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: PreviewMigrationStackProps) {
    super(scope, id, props)

    if (
      props.availabilityZones.length !== props.privateSubnetIds.length ||
      props.privateSubnetIds.length !== props.privateSubnetRouteTableIds.length
    ) {
      throw new Error('availabilityZones, privateSubnetIds and privateSubnetRouteTableIds must have the same length')
    }

    // CodeBuild 必须进入私有子网，才能连接不可公开访问的 RDS。
    // 私有子网还需要已有 NAT，供构建过程从 GitHub 拉代码和下载 Go Module。
    const vpc = ec2.Vpc.fromVpcAttributes(this, 'SharedVpc', {
      vpcId: props.vpcId,
      availabilityZones: props.availabilityZones,
      privateSubnetIds: props.privateSubnetIds,
      privateSubnetRouteTableIds: props.privateSubnetRouteTableIds,
    })
    const privateSubnets = props.privateSubnetIds.map((subnetId, index) =>
      ec2.Subnet.fromSubnetAttributes(this, `PrivateSubnet${index + 1}`, {
        subnetId,
        availabilityZone: props.availabilityZones[index],
        routeTableId: props.privateSubnetRouteTableIds[index],
      }))

    // CodeBuild 使用独立安全组；它不需要任何入站规则，只需要出站访问 RDS、GitHub 和 AWS API。
    const codeBuildSecurityGroup = new ec2.SecurityGroup(this, 'CodeBuildSecurityGroup', {
      vpc,
      securityGroupName: 'hono-sam-preview-codebuild-sg',
      description: 'PR preview CodeBuild database migration runner',
      allowAllOutbound: true,
    })
    const databaseSecurityGroup = ec2.SecurityGroup.fromSecurityGroupId(
      this,
      'DatabaseSecurityGroup',
      props.databaseSecurityGroupId,
      { mutable: true },
    )
    databaseSecurityGroup.addIngressRule(
      codeBuildSecurityGroup,
      ec2.Port.tcp(5432),
      // EC2 安全组规则描述只允许特定 ASCII 字符，不能使用中文。
      'Allow PR preview CodeBuild PostgreSQL migrations',
    )

    const databaseSecret = secretsmanager.Secret.fromSecretCompleteArn(
      this,
      'SharedDatabaseSecret',
      props.databaseSecretArn,
    )
    const logGroup = new logs.LogGroup(this, 'MigrationLogGroup', {
      logGroupName: '/aws/codebuild/hono-sam-preview-database',
      retention: logs.RetentionDays.ONE_WEEK,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    })

    const project = new codebuild.Project(this, 'MigrationProject', {
      projectName: 'hono-sam-preview-database',
      description: '在 VPC 内执行 PR 独立 Schema 的创建、迁移和删除',
      // 不绑定 GitHub OAuth。项目使用 NO_SOURCE，BuildSpec 按工作流传入的 SHA 拉取公开仓库。
      buildSpec: codebuild.BuildSpec.fromObject({
        version: '0.2',
        phases: {
          install: {
            'runtime-versions': {
              golang: '1.26',
            },
          },
          pre_build: {
            commands: [
              'set -euo pipefail',
              'test -n "${SOURCE_SHA:-}" || { echo "SOURCE_SHA is required" >&2; exit 1; }',
              '[[ "$SOURCE_SHA" =~ ^[0-9a-f]{40}$ ]] || { echo "SOURCE_SHA must be a 40-character commit SHA" >&2; exit 1; }',
              '[[ "${PREVIEW_OPERATION:-}" == "migrate" || "${PREVIEW_OPERATION:-}" == "drop-schema" ]] || { echo "PREVIEW_OPERATION must be migrate or drop-schema" >&2; exit 1; }',
              '[[ "${DB_SCHEMA:-}" =~ ^(feature|fix|chore|refactor|docs|test)_[a-z0-9]+(_[a-z0-9]+)*_pr_[1-9][0-9]*$ ]] || { echo "DB_SCHEMA is not an allowed PR preview schema" >&2; exit 1; }',
            ],
          },
          build: {
            commands: [
              'set -euo pipefail',
              'rm -rf /tmp/hono-sam-source',
              'git init /tmp/hono-sam-source',
              'git -C /tmp/hono-sam-source fetch --depth 1 "$REPOSITORY_URL" "$SOURCE_SHA"',
              'git -C /tmp/hono-sam-source checkout --detach FETCH_HEAD',
              'cd /tmp/hono-sam-source/go-service',
              'if [[ "$PREVIEW_OPERATION" == "migrate" ]]; then go run ./cmd/migrate; else ALLOW_DROP_SCHEMA="$DB_SCHEMA" go run ./cmd/drop-schema; fi',
            ],
          },
        },
      }),
      environment: {
        // CDK 当前没有 STANDARD_8_0 常量，因此显式使用官方 Ubuntu 24.04 镜像。
        buildImage: codebuild.LinuxBuildImage.fromCodeBuildImageId('aws/codebuild/standard:8.0'),
        computeType: codebuild.ComputeType.SMALL,
        privileged: false,
      },
      environmentVariables: {
        REPOSITORY_URL: { value: props.repositoryUrl },
        AWS_REGION: { value: this.region },
        DATABASE_SECRET_ARN: { value: props.databaseSecretArn },
        DB_HOST: { value: props.databaseHost },
        DB_NAME: { value: props.databaseName },
        DB_SSL: { value: 'true' },
        GO_DB_MAX_CONNECTIONS: { value: '2' },
      },
      vpc,
      subnetSelection: { subnets: privateSubnets },
      securityGroups: [codeBuildSecurityGroup],
      timeout: cdk.Duration.minutes(20),
      queuedTimeout: cdk.Duration.minutes(30),
      // 共享数据库迁移器串行执行，避免多个 PR 同时修改 Schema。
      concurrentBuildLimit: 1,
      grantReportGroupPermissions: false,
      logging: {
        cloudWatch: {
          logGroup,
          prefix: 'migration',
        },
      },
    })
    databaseSecret.grantRead(project)

    cdk.Tags.of(this).add('Project', 'hono-sam-learning')
    cdk.Tags.of(this).add('Environment', 'preview-shared')
    cdk.Tags.of(this).add('ManagedBy', 'cdk')

    new cdk.CfnOutput(this, 'CodeBuildProjectName', {
      description: 'GitHub Environment Variable PREVIEW_CODEBUILD_PROJECT_NAME',
      value: project.projectName,
    })
    new cdk.CfnOutput(this, 'CodeBuildSecurityGroupId', {
      description: '只允许该安全组访问 RDS 5432',
      value: codeBuildSecurityGroup.securityGroupId,
    })
  }
}
