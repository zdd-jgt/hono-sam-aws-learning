import * as cdk from 'aws-cdk-lib'
import * as ec2 from 'aws-cdk-lib/aws-ec2'
import * as ecr from 'aws-cdk-lib/aws-ecr'
import * as ecs from 'aws-cdk-lib/aws-ecs'
import * as iam from 'aws-cdk-lib/aws-iam'
import * as logs from 'aws-cdk-lib/aws-logs'
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager'
import * as servicediscovery from 'aws-cdk-lib/aws-servicediscovery'
import type { Construct } from 'constructs'

export interface GoCanaryStackProps extends cdk.StackProps {
  vpcId: string
  availabilityZones: string[]
  privateSubnetIds: string[]
  privateSubnetRouteTableIds: string[]
  goSecurityGroupId: string
  ecsClusterName: string
  ecrRepositoryName: string
  goImageTag: string
  databaseSecretArn: string
  databaseHost: string
  databaseName: string
  cloudMapNamespaceId: string
  cloudMapNamespaceName: string
  desiredCount: number
}

export class GoCanaryStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: GoCanaryStackProps) {
    super(scope, id, props)

    if (
      props.availabilityZones.length !== props.privateSubnetIds.length ||
      props.privateSubnetIds.length !== props.privateSubnetRouteTableIds.length
    ) {
      throw new Error('availabilityZones, privateSubnetIds and privateSubnetRouteTableIds must have the same length')
    }
    if (!Number.isInteger(props.desiredCount) || props.desiredCount < 0 || props.desiredCount > 1) {
      throw new Error('Go Canary desiredCount must be 0 or 1 in the learning environment')
    }

    // 只导入现有共享资源；删除这个 Stack 不会删除 VPC、RDS 或正式 Go Service。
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

    const taskRole = new iam.Role(this, 'GoCanaryTaskRole', {
      assumedBy: new iam.ServicePrincipal('ecs-tasks.amazonaws.com'),
      // IAM Role description 只允许 AWS 规定的 ASCII 字符，不能写中文。
      description: 'Allows the Go Canary task to read the shared database secret',
    })
    databaseSecret.grantRead(taskRole)

    const taskDefinition = new ecs.FargateTaskDefinition(this, 'GoCanaryTaskDefinition', {
      family: 'hono-sam-go-canary',
      cpu: 256,
      memoryLimitMiB: 512,
      runtimePlatform: {
        cpuArchitecture: ecs.CpuArchitecture.X86_64,
        operatingSystemFamily: ecs.OperatingSystemFamily.LINUX,
      },
      taskRole,
    })
    const logGroup = new logs.LogGroup(this, 'GoCanaryLogGroup', {
      logGroupName: '/ecs/hono-sam-go-canary',
      retention: logs.RetentionDays.ONE_WEEK,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    })
    const container = taskDefinition.addContainer('GoCanaryContainer', {
      containerName: 'go-service',
      image: ecs.ContainerImage.fromEcrRepository(repository, props.goImageTag),
      environment: {
        AWS_REGION: this.region,
        DATABASE_SECRET_ARN: props.databaseSecretArn,
        DB_HOST: props.databaseHost,
        DB_NAME: props.databaseName,
        DB_SSL: 'true',
        // stable 和 canary 同时访问 public，所以迁移必须兼容新旧版本。
        DB_SCHEMA: 'public',
        GO_PORT: '8080',
        GO_DB_MAX_CONNECTIONS: '5',
      },
      logging: ecs.LogDrivers.awsLogs({
        logGroup,
        streamPrefix: 'go-canary',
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

    const service = new ecs.FargateService(this, 'GoCanaryService', {
      serviceName: 'hono-sam-go-canary',
      cluster,
      taskDefinition,
      desiredCount: props.desiredCount,
      minHealthyPercent: 100,
      maxHealthyPercent: 200,
      assignPublicIp: false,
      securityGroups: [goSecurityGroup],
      vpcSubnets: { subnets: privateSubnets },
      circuitBreaker: { rollback: true },
      cloudMapOptions: {
        cloudMapNamespace: namespace,
        name: 'go-canary',
        dnsRecordType: servicediscovery.DnsRecordType.A,
        dnsTtl: cdk.Duration.seconds(30),
      },
    })
    service.node.addDependency(logGroup)

    cdk.Tags.of(this).add('Project', 'hono-sam-learning')
    cdk.Tags.of(this).add('Environment', 'production-canary')
    cdk.Tags.of(this).add('ManagedBy', 'cdk')

    new cdk.CfnOutput(this, 'GoCanaryServiceName', { value: service.serviceName })
    new cdk.CfnOutput(this, 'GoCanaryImageTag', { value: props.goImageTag })
    new cdk.CfnOutput(this, 'GoCanaryBaseUrl', {
      value: `http://go-canary.${props.cloudMapNamespaceName}:8080`,
    })
  }
}
