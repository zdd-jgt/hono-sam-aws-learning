import * as cdk from 'aws-cdk-lib'
import * as ecr from 'aws-cdk-lib/aws-ecr'
import * as ecs from 'aws-cdk-lib/aws-ecs'
import * as iam from 'aws-cdk-lib/aws-iam'
import * as logs from 'aws-cdk-lib/aws-logs'
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager'
import type { Construct } from 'constructs'

export interface PreviewMigrationStackProps extends cdk.StackProps {
  taskFamily: string
  roleNamePrefix: string
  logGroupName: string
  ecrRepositoryName: string
  goImageTag: string
  databaseSecretArn: string
  databaseHost: string
  databaseName: string
  defaultCommand: 'migrate' | 'drop-schema'
  environmentName: 'preview-shared' | 'pr'
  pullRequestNumber?: number
}

// 这里只创建 Fargate TaskDefinition；真正使用哪个子网和安全组由受信任工作流在 run-task 时指定。
// 迁移任务执行完即退出，不创建长期 ECS Service，也不需要 ALB 或 Cloud Map。
export class PreviewMigrationStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: PreviewMigrationStackProps) {
    super(scope, id, props)

    const repository = ecr.Repository.fromRepositoryName(
      this,
      'SharedGoRepository',
      props.ecrRepositoryName,
    )
    const databaseSecret = secretsmanager.Secret.fromSecretCompleteArn(
      this,
      'SharedDatabaseSecret',
      props.databaseSecretArn,
    )

    const taskRole = new iam.Role(this, 'MigrationTaskRole', {
      roleName: `${props.roleNamePrefix}-task`,
      assumedBy: new iam.ServicePrincipal('ecs-tasks.amazonaws.com'),
      description: 'Read the database secret for an ECS preview migration task',
    })
    databaseSecret.grantRead(taskRole)

    const logGroup = new logs.LogGroup(this, 'MigrationLogGroup', {
      logGroupName: props.logGroupName,
      retention: logs.RetentionDays.ONE_WEEK,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    })

    const executionRole = new iam.Role(this, 'MigrationExecutionRole', {
      roleName: `${props.roleNamePrefix}-execution`,
      assumedBy: new iam.ServicePrincipal('ecs-tasks.amazonaws.com'),
      description: 'Pull the migration image and publish ECS task logs',
    })
    // Execution Role 只服务于 ECS Agent：登录 ECR、拉取当前仓库镜像并写入当前日志组。
    // 数据库 Secret 仍由上面的 Task Role 读取，两个角色不能混用。
    executionRole.addToPolicy(new iam.PolicyStatement({
      actions: ['ecr:GetAuthorizationToken'],
      resources: ['*'],
    }))
    repository.grantPull(executionRole)
    logGroup.grantWrite(executionRole)

    const taskDefinition = new ecs.FargateTaskDefinition(this, 'MigrationTaskDefinition', {
      family: props.taskFamily,
      cpu: 256,
      memoryLimitMiB: 512,
      runtimePlatform: {
        cpuArchitecture: ecs.CpuArchitecture.X86_64,
        operatingSystemFamily: ecs.OperatingSystemFamily.LINUX,
      },
      taskRole,
      executionRole,
    })
    taskDefinition.addContainer('MigrationContainer', {
      containerName: 'migration',
      image: ecs.ContainerImage.fromEcrRepository(repository, props.goImageTag),
      command: [
        props.defaultCommand === 'migrate' ? './go-migrate' : './go-drop-schema',
      ],
      environment: {
        AWS_REGION: this.region,
        DATABASE_SECRET_ARN: props.databaseSecretArn,
        DB_HOST: props.databaseHost,
        DB_NAME: props.databaseName,
        DB_SSL: 'true',
        GO_DB_MAX_CONNECTIONS: '2',
      },
      logging: ecs.LogDrivers.awsLogs({
        logGroup,
        streamPrefix: 'migration',
      }),
    })

    cdk.Tags.of(this).add('Project', 'hono-sam-learning')
    cdk.Tags.of(this).add('Environment', props.environmentName)
    cdk.Tags.of(this).add('ManagedBy', 'cdk')
    if (props.pullRequestNumber !== undefined) {
      cdk.Tags.of(this).add('PullRequest', String(props.pullRequestNumber))
    }

    new cdk.CfnOutput(this, 'MigrationTaskDefinitionArn', {
      description: 'TaskDefinition used by the trusted workflow with ecs:RunTask',
      value: taskDefinition.taskDefinitionArn,
    })
    new cdk.CfnOutput(this, 'MigrationTaskRoleArn', {
      description: 'Task role that the GitHub OIDC role may pass to ECS',
      value: taskRole.roleArn,
    })
    new cdk.CfnOutput(this, 'MigrationExecutionRoleArn', {
      description: 'Execution role that the GitHub OIDC role may pass to ECS',
      value: executionRole.roleArn,
    })
  }
}
