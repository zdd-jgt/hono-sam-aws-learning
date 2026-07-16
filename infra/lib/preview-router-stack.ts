import * as path from 'node:path'

import * as cdk from 'aws-cdk-lib'
import * as apigatewayv2 from 'aws-cdk-lib/aws-apigatewayv2'
import * as integrations from 'aws-cdk-lib/aws-apigatewayv2-integrations'
import * as iam from 'aws-cdk-lib/aws-iam'
import * as lambda from 'aws-cdk-lib/aws-lambda'
import * as nodejs from 'aws-cdk-lib/aws-lambda-nodejs'
import * as logs from 'aws-cdk-lib/aws-logs'
import type { Construct } from 'constructs'

export class PreviewRouterStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: cdk.StackProps = {}) {
    super(scope, id, props)

    const targetFunctionPrefix = 'hono-sam-preview-'
    const routerFunctionName = 'hono-sam-preview-router'

    const router = new nodejs.NodejsFunction(this, 'PreviewRouterFunction', {
      functionName: routerFunctionName,
      description: '按 X-Junigo-Deployment 调用对应 PR 的 Hono Lambda',
      entry: path.resolve(__dirname, '../../src/preview-router.ts'),
      projectRoot: path.resolve(__dirname, '../..'),
      depsLockFilePath: path.resolve(__dirname, '../../package-lock.json'),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 256,
      timeout: cdk.Duration.seconds(15),
      environment: {
        TARGET_FUNCTION_PREFIX: targetFunctionPrefix,
      },
      bundling: {
        // 固定 SDK 版本，避免 Lambda 运行时自带 SDK 更新后产生行为差异。
        bundleAwsSDK: true,
        minify: true,
        sourceMap: true,
        target: 'node24',
      },
    })

    // Router 只能调用规定前缀的 PR Lambda，不能调用账号内其他函数。
    router.addToRolePolicy(new iam.PolicyStatement({
      actions: ['lambda:InvokeFunction'],
      resources: [this.formatArn({
        service: 'lambda',
        resource: 'function',
        resourceName: `${targetFunctionPrefix}*-api`,
      })],
    }))

    new logs.LogGroup(this, 'PreviewRouterLogGroup', {
      logGroupName: `/aws/lambda/${routerFunctionName}`,
      retention: logs.RetentionDays.ONE_WEEK,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    })

    const integration = new integrations.HttpLambdaIntegration(
      'PreviewRouterIntegration',
      router,
      { payloadFormatVersion: apigatewayv2.PayloadFormatVersion.VERSION_2_0 },
    )
    const api = new apigatewayv2.HttpApi(this, 'SharedPreviewHttpApi', {
      apiName: 'hono-sam-preview-router-api',
      description: '所有 PR 预览环境共用的入口',
      defaultIntegration: integration,
      corsPreflight: {
        allowOrigins: ['https://hono-sam-profile.pages.dev'],
        allowHeaders: ['content-type', 'x-junigo-deployment'],
        allowMethods: [apigatewayv2.CorsHttpMethod.ANY],
        maxAge: cdk.Duration.minutes(10),
      },
    })

    new cdk.CfnOutput(this, 'SharedPreviewApiUrl', {
      description: 'Cloudflare Pages 的 SHARED_API_BASE_URL',
      value: api.apiEndpoint,
    })
    new cdk.CfnOutput(this, 'PreviewRouterFunctionName', {
      value: router.functionName,
    })
  }
}
