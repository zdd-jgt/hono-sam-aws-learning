import {
  CloudWatchClient,
  PutMetricDataCommand,
  type PutMetricDataCommandInput,
} from '@aws-sdk/client-cloudwatch'

let cloudWatchClient: CloudWatchClient | undefined

export function buildHttp5xxMetric(): PutMetricDataCommandInput {
  return {
    Namespace: 'HonoSam',
    MetricData: [{
      MetricName: 'Http5xx',
      Dimensions: [{ Name: 'Service', Value: 'HonoApi' }],
      Unit: 'Count',
      Value: 1,
      Timestamp: new Date(),
      StorageResolution: 60,
    }],
  }
}

export async function recordHttp5xxMetric(status: number) {
  // 本地开发没有 Lambda 运行时变量，不连接 AWS CloudWatch。
  if (!process.env.AWS_LAMBDA_FUNCTION_NAME || status < 500) {
    return false
  }

  cloudWatchClient ??= new CloudWatchClient({})
  await cloudWatchClient.send(new PutMetricDataCommand(buildHttp5xxMetric()))
  return true
}
