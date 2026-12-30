import { ConditionalCheckFailedException, DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { DynamoDBDocumentClient, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb'
import { awsCredentialsProvider } from '@vercel/oidc-aws-credentials-provider'

import type { Store } from './store.ts'

/**
 * 표 하나에 `pk`(문자열)를 파티션 키로 쓴다. 정렬 키와 인덱스는 없다.
 * 접속 정보는 Vercel에 DynamoDB를 연결하면 생기는 환경 변수에서 읽는다.
 */
export function dynamoStore(): Store {
  const { AWS_REGION, AWS_ROLE_ARN, DYNAMODB_TABLE_NAME, DYNAMODB_ENDPOINT } = process.env
  if (!DYNAMODB_TABLE_NAME) throw new Error('DYNAMODB_TABLE_NAME이 없습니다.')
  const TableName = DYNAMODB_TABLE_NAME
  const client = DynamoDBDocumentClient.from(
    new DynamoDBClient({
      ...(AWS_REGION && { region: AWS_REGION }),
      ...(DYNAMODB_ENDPOINT && { endpoint: DYNAMODB_ENDPOINT }),
      ...(AWS_ROLE_ARN && { credentials: awsCredentialsProvider({ roleArn: AWS_ROLE_ARN }) }),
    }),
  )

  return {
    async get(pk) {
      const { Item } = await client.send(
        new GetCommand({ TableName, Key: { pk }, ConsistentRead: true }),
      )
      if (typeof Item?.rev !== 'number' || typeof Item.body !== 'string') return null
      return { rev: Item.rev, body: Item.body }
    },
    async put(pk, { rev, body }) {
      try {
        await client.send(
          new PutCommand({
            TableName,
            Item: { pk, rev, body },
            ...(rev === 1
              ? { ConditionExpression: 'attribute_not_exists(pk)' }
              : {
                  ConditionExpression: 'rev = :before',
                  ExpressionAttributeValues: { ':before': rev - 1 },
                }),
          }),
        )
        return true
      } catch (error) {
        if (error instanceof ConditionalCheckFailedException) return false
        throw error
      }
    },
  }
}
