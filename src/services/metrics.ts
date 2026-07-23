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
  // 本地开发或未启用 API 告警时不连接 CloudWatch，避免生成无用的自定义指标。
  if (
    !process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.ENABLE_API_METRICS !== 'true' ||
    status < 500
  ) {
    return false
  }

  cloudWatchClient ??= new CloudWatchClient({})
  await cloudWatchClient.send(new PutMetricDataCommand(buildHttp5xxMetric()))
  return true
}
