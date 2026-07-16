import {
  InvokeCommand,
  LambdaClient,
  type InvokeCommandInput,
} from '@aws-sdk/client-lambda'
import type {
  APIGatewayProxyEventV2,
  APIGatewayProxyStructuredResultV2,
} from 'aws-lambda'

const deploymentHeader = 'x-junigo-deployment'
// Lambda 函数名最长 64 字符；前缀和 -api 会占用 21 个字符，因此限制为 40。
const deploymentPattern = /^[a-z][a-z0-9-]{0,39}$/

type InvokeTarget = (
  input: InvokeCommandInput,
) => Promise<{
  FunctionError?: string | undefined
  Payload?: Uint8Array | undefined
}>

function jsonResponse(
  statusCode: number,
  body: Record<string, string>,
): APIGatewayProxyStructuredResultV2 {
  return {
    statusCode,
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify(body),
  }
}

function readDeploymentHeader(headers: Record<string, string | undefined>): string {
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === deploymentHeader) {
      return value?.trim().toLowerCase() ?? ''
    }
  }
  return ''
}

function parseTargetResponse(payload?: Uint8Array): APIGatewayProxyStructuredResultV2 | undefined {
  if (!payload?.length) {
    return undefined
  }

  const parsed: unknown = JSON.parse(new TextDecoder().decode(payload))
  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    !('statusCode' in parsed) ||
    typeof parsed.statusCode !== 'number'
  ) {
    return undefined
  }
  return parsed as APIGatewayProxyStructuredResultV2
}

// Router 自己不处理业务，只按 Header 把完整的 API Gateway 事件交给对应 PR Lambda。
// invokeTarget 使用依赖注入，单元测试不会真的访问 AWS。
export function createPreviewRouterHandler(invokeTarget: InvokeTarget) {
  return async (
    event: APIGatewayProxyEventV2,
  ): Promise<APIGatewayProxyStructuredResultV2> => {
    const deployment = readDeploymentHeader(event.headers ?? {})
    if (!deploymentPattern.test(deployment)) {
      return jsonResponse(400, {
        error: `missing or invalid ${deploymentHeader} header`,
      })
    }

    const prefix = process.env.TARGET_FUNCTION_PREFIX ?? 'hono-sam-preview-'
    const functionName = `${prefix}${deployment}-api`

    try {
      const result = await invokeTarget({
        FunctionName: functionName,
        InvocationType: 'RequestResponse',
        Payload: Buffer.from(JSON.stringify(event)),
      })

      if (result.FunctionError) {
        return jsonResponse(502, { error: 'preview backend execution failed' })
      }

      const response = parseTargetResponse(result.Payload)
      return response ?? jsonResponse(502, { error: 'preview backend returned an invalid response' })
    } catch {
      // 不把 AWS 错误、函数 ARN 或内部资源名暴露给浏览器。
      return jsonResponse(502, { error: 'preview backend is unavailable' })
    }
  }
}

let client: LambdaClient | undefined

export const handler = createPreviewRouterHandler(async (input) => {
  client ??= new LambdaClient({})
  return client.send(new InvokeCommand(input))
})
