import * as path from 'node:path'

import * as cdk from 'aws-cdk-lib'
import * as ec2 from 'aws-cdk-lib/aws-ec2'
import * as ecr from 'aws-cdk-lib/aws-ecr'
import * as ecs from 'aws-cdk-lib/aws-ecs'
import * as iam from 'aws-cdk-lib/aws-iam'
import * as lambda from 'aws-cdk-lib/aws-lambda'
import * as nodejs from 'aws-cdk-lib/aws-lambda-nodejs'
import * as logs from 'aws-cdk-lib/aws-logs'
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager'
import * as servicediscovery from 'aws-cdk-lib/aws-servicediscovery'
import type { Construct } from 'constructs'

import { createPreviewNames } from './preview-names.js'

export interface PrEnvironmentStackProps extends cdk.StackProps {
  branchName: string
  pullRequestNumber: number
  vpcId: string
  availabilityZones: string[]
  privateSubnetIds: string[]
  privateSubnetRouteTableIds: string[]
  lambdaSecurityGroupId: string
  goSecurityGroupId: string
  ecsClusterName: string
  ecrRepositoryName: string
  goImageTag: string
  databaseSecretArn: string
  authSecretArn: string
  databaseHost: string
  databaseName: string
  cloudMapNamespaceId: string
  cloudMapNamespaceName: string
}

export class PrEnvironmentStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: PrEnvironmentStackProps) {
    super(scope, id, props)

    const names = createPreviewNames(props.branchName, props.pullRequestNumber)
    if (
      props.availabilityZones.length !== props.privateSubnetIds.length ||
      props.privateSubnetIds.length !== props.privateSubnetRouteTableIds.length
    ) {
      throw new Error('availabilityZones, privateSubnetIds and privateSubnetRouteTableIds must have the same length')
    }

    // 只导入已经手工创建的共享网络，不让每个 PR 重复创建 VPC、NAT 或 RDS。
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
    const lambdaSecurityGroup = ec2.SecurityGroup.fromSecurityGroupId(
      this,
      'LambdaSecurityGroup',
      props.lambdaSecurityGroupId,
    )
    const goSecurityGroup = ec2.SecurityGroup.fromSecurityGroupId(
      this,
      'GoSecurityGroup',
      props.goSecurityGroupId,
    )

    const namespaceArn = this.formatArn({
      service: 'servicediscovery',
      resource: 'namespace',
      resourceName: props.cloudMapNamespaceId,
    })
    const namespace = servicediscovery.PrivateDnsNamespace.fromPrivateDnsNamespaceAttributes(
      this,
      'SharedCloudMapNamespace',
      {
        namespaceId: props.cloudMapNamespaceId,
        namespaceName: props.cloudMapNamespaceName,
        namespaceArn,
      },
    )
    const cluster = ecs.Cluster.fromClusterAttributes(this, 'SharedCluster', {
      clusterName: props.ecsClusterName,
      vpc,
      securityGroups: [],
      defaultCloudMapNamespace: namespace,
    })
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
    const authSecret = secretsmanager.Secret.fromSecretCompleteArn(
      this,
      'SharedAuthSecret',
      props.authSecretArn,
    )

    const taskRole = new iam.Role(this, 'GoTaskRole', {
      assumedBy: new iam.ServicePrincipal('ecs-tasks.amazonaws.com'),
      description: `只允许 PR #${props.pullRequestNumber} 的 Go Task 读取共享数据库 Secret`,
    })
    databaseSecret.grantRead(taskRole)

    const taskDefinition = new ecs.FargateTaskDefinition(this, 'GoTaskDefinition', {
      family: `hono-sam-${names.resourceSuffix}`,
      cpu: 256,
      memoryLimitMiB: 512,
      runtimePlatform: {
        cpuArchitecture: ecs.CpuArchitecture.X86_64,
        operatingSystemFamily: ecs.OperatingSystemFamily.LINUX,
      },
      taskRole,
    })
    const goLogGroup = new logs.LogGroup(this, 'GoLogGroup', {
      logGroupName: `/ecs/hono-sam-preview/${names.resourceSuffix}`,
      retention: logs.RetentionDays.ONE_WEEK,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    })
    const container = taskDefinition.addContainer('GoContainer', {
      containerName: 'go-service',
      image: ecs.ContainerImage.fromEcrRepository(repository, props.goImageTag),
      environment: {
        AWS_REGION: this.region,
        DATABASE_SECRET_ARN: props.databaseSecretArn,
        DB_HOST: props.databaseHost,
        DB_NAME: props.databaseName,
        DB_SSL: 'true',
        DB_SCHEMA: names.databaseSchema,
        GO_PORT: '8080',
        GO_DB_MAX_CONNECTIONS: '5',
      },
      logging: ecs.LogDrivers.awsLogs({
        logGroup: goLogGroup,
        streamPrefix: 'go',
      }),
      healthCheck: {
        command: ['CMD-SHELL', 'wget -qO- http://127.0.0.1:8080/internal/health >/dev/null || exit 1'],
        interval: cdk.Duration.seconds(30),
        timeout: cdk.Duration.seconds(5),
        retries: 3,
        startPeriod: cdk.Duration.seconds(15),
      },
    })
    container.addPortMappings({ containerPort: 8080, protocol: ecs.Protocol.TCP })

    const goService = new ecs.FargateService(this, 'GoService', {
      serviceName: `hono-sam-${names.resourceSuffix}`,
      cluster,
      taskDefinition,
      desiredCount: 1,
      minHealthyPercent: 100,
      maxHealthyPercent: 200,
      assignPublicIp: false,
      securityGroups: [goSecurityGroup],
      vpcSubnets: { subnets: privateSubnets },
      circuitBreaker: { rollback: true },
      cloudMapOptions: {
        cloudMapNamespace: namespace,
        name: names.cloudMapServiceName,
        dnsRecordType: servicediscovery.DnsRecordType.A,
        dnsTtl: cdk.Duration.seconds(30),
      },
    })

    const honoLogGroup = new logs.LogGroup(this, 'HonoLogGroup', {
      logGroupName: `/aws/lambda/${names.lambdaFunctionName}`,
      retention: logs.RetentionDays.ONE_WEEK,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    })
    const honoFunction = new nodejs.NodejsFunction(this, 'HonoFunction', {
      functionName: names.lambdaFunctionName,
      description: `PR #${props.pullRequestNumber} Hono preview backend`,
      entry: path.resolve(__dirname, '../../src/lambda.ts'),
      projectRoot: path.resolve(__dirname, '../..'),
      depsLockFilePath: path.resolve(__dirname, '../../package-lock.json'),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 256,
      timeout: cdk.Duration.seconds(15),
      vpc,
      vpcSubnets: { subnets: privateSubnets },
      securityGroups: [lambdaSecurityGroup],
      environment: {
        GO_SERVICE_BASE_URL: `http://${names.cloudMapServiceName}.${props.cloudMapNamespaceName}:8080`,
        GO_SERVICE_TIMEOUT_MS: '5000',
        AUTH_SECRET_ARN: props.authSecretArn,
        AWS_NODEJS_CONNECTION_REUSE_ENABLED: '1',
      },
      bundling: {
        minify: true,
        sourceMap: true,
        target: 'node24',
      },
    })
    // PR Hono 与正式环境共用管理员账号，但只获得读取这一个 Secret 的权限。
    authSecret.grantRead(honoFunction)
    honoFunction.node.addDependency(goService, honoLogGroup)

    cdk.Tags.of(this).add('Project', 'hono-sam-learning')
    cdk.Tags.of(this).add('Environment', 'pr')
    cdk.Tags.of(this).add('PullRequest', String(props.pullRequestNumber))
    cdk.Tags.of(this).add('DeploymentKey', names.deploymentKey)
    cdk.Tags.of(this).add('ManagedBy', 'cdk')

    new cdk.CfnOutput(this, 'DeploymentKey', { value: names.deploymentKey })
    new cdk.CfnOutput(this, 'DatabaseSchema', { value: names.databaseSchema })
    new cdk.CfnOutput(this, 'HonoFunctionName', { value: honoFunction.functionName })
    new cdk.CfnOutput(this, 'GoServiceName', { value: goService.serviceName })
    new cdk.CfnOutput(this, 'GoImageTag', { value: props.goImageTag })
  }
}
