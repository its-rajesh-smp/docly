import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';

export type FileMetadata = { contentType: string; size: number };
@Injectable()
export class S3Repository {
  private readonly bucket: string | undefined;
  private readonly region: string | undefined;
  private readonly client: S3Client;

  constructor(config: ConfigService<Env, true>) {
    this.bucket = config.get('AWS_BUCKET_NAME', { infer: true });
    this.region = config.get('AWS_REGION', { infer: true });
    this.client = new S3Client({
      region: this.region,
      requestChecksumCalculation: 'WHEN_REQUIRED',
    });
  }

  /**
   * Checks whether both a bucket name and a region were supplied.
   */
  isConfigured() {
    return Boolean(this.bucket && this.region);
  }

  /**
   * Signs a PUT with the expected size, content type and a condition preventing overwrites.
   * @param key S3 object key for the file.
   * @param file Expected file size in bytes and MIME type.
   * @param expiresIn URL lifetime in seconds.
   */
  signUpload(key: string, file: FileMetadata, expiresIn: number) {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: file.contentType,
      ContentLength: file.size,
      IfNoneMatch: '*',
    });
    return getSignedUrl(this.client, command, {
      expiresIn,
      signableHeaders: new Set([
        'content-type',
        'content-length',
        'if-none-match',
      ]),
    });
  }

  /**
   * Reads the stored size and content type with a HEAD request.
   * @param key S3 object key for the file.
   */
  async metadata(key: string) {
    const result = await this.client.send(
      new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    return {
      size: result.ContentLength,
      contentType: result.ContentType,
      metadata: result.Metadata,
      etag: result.ETag,
    };
  }

  /**
   * Fetches object bytes for server-side processing.
   * @param key Verified S3 object key.
   * @throws When S3 fails to return a readable object.
   */
  async read(key: string) {
    const result = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
    );

    if (!result.Body) throw new Error('Missing S3 response body');

    return result.Body.transformToByteArray();
  }

  /**
   * Persist an API-generated artifact in the configured bucket.
   * @param key Destination object key.
   * @param body Generated file contents.
   * @param contentType MIME type of the artifact.
   * @param options Optional object metadata and conditional write guard.
   */
  async write(
    key: string,
    body: Uint8Array,
    contentType: string,
    options?: { metadata?: Record<string, string>; ifMatch?: string },
  ) {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        Metadata: options?.metadata,
        IfMatch: options?.ifMatch,
      }),
    );
  }

  /**
   * Delete generated objects without touching the original file.
   * @param key Original file key without a trailing slash.
   */
  async removeArtifacts(key: string) {
    const prefix = key + '/';

    let token: string | undefined;

    do {
      const result = await this.client.send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          Prefix: prefix,
          ContinuationToken: token,
        }),
      );

      for (const object of result.Contents ?? []) {
        if (object.Key?.startsWith(prefix)) {
          await this.remove(object.Key);
        }
      }

      token = result.NextContinuationToken;
    } while (token);
  }

  /**
   * Sign a GET for inline viewing or a named attachment.
   * @param key S3 object key for the file.
   * @param name Attachment filename, omitted for inline previews.
   * @param expiresIn URL lifetime in seconds.
   */
  signDownload(key: string, name: string | undefined, expiresIn: number) {
    const disposition = name
      ? "attachment; filename*=UTF-8''" +
        encodeURIComponent(name).replace(/'/g, '%27')
      : 'inline';

    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ResponseContentDisposition: disposition,
    });
    return getSignedUrl(this.client, command, { expiresIn });
  }

  /**
   * Deletes the object identified by its key from the configured bucket.
   * @param key S3 object key for the file.
   */
  async remove(key: string) {
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
    );
  }
}
