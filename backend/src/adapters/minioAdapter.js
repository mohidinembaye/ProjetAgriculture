export async function createMinioAdapter(minioConfig) {
  const { Client } = await import('minio');
  const client = new Client({
    endPoint: minioConfig.endPoint,
    port: minioConfig.port,
    useSSL: minioConfig.useSSL,
    accessKey: minioConfig.accessKey,
    secretKey: minioConfig.secretKey
  });

  async function ensureBucket(bucket) {
    const exists = await client.bucketExists(bucket);
    if (!exists) {
      await client.makeBucket(bucket, 'us-east-1');
    }
  }

  return {
    ensureBucket,
    async putObject(bucket, objectKey, buffer, contentType) {
      await ensureBucket(bucket);
      await client.putObject(bucket, objectKey, buffer, buffer.length, {
        'Content-Type': contentType
      });
    },

    async getObject(bucket, objectKey) {
      const stat = await client.statObject(bucket, objectKey);
      const stream = await client.getObject(bucket, objectKey);
      const chunks = [];
      for await (const chunk of stream) {
        chunks.push(chunk);
      }
      return {
        buffer: Buffer.concat(chunks),
        contentType: stat.metaData?.['content-type'] || 'application/octet-stream'
      };
    },

    async checkHealth() {
      try {
        await client.listBuckets();
        return true;
      } catch {
        return false;
      }
    }
  };
}

export function createMockMinioAdapter() {
  const objects = new Map();
  const buckets = new Set();

  return {
    objects,
    buckets,
    async ensureBucket(bucket) {
      buckets.add(bucket);
    },
    async putObject(bucket, objectKey, buffer, contentType) {
      buckets.add(bucket);
      objects.set(`${bucket}/${objectKey}`, {
        bucket,
        objectKey,
        buffer: Buffer.from(buffer),
        contentType
      });
    },

    async getObject(bucket, objectKey) {
      const entry = objects.get(`${bucket}/${objectKey}`);
      if (!entry) {
        const err = new Error('Object not found');
        err.code = 'NoSuchKey';
        throw err;
      }
      return {
        buffer: entry.buffer,
        contentType: entry.contentType
      };
    },

    async checkHealth() {
      return true;
    }
  };
}
