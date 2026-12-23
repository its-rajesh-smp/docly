import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  paginateListObjectsV2,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';

type FileMetadata = { contentType: string; size: number };
const S3_TIMEOUT = 300; // seconds

@Injectable()
export class S3Service {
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
   * Run an S3 operation and handle errors, throwing appropriate exceptions.
   * @param operation
   * @returns
   */
  private async run<T>(operation: () => Promise<T>): Promise<T> {
    if (!this.bucket || !this.region)
      throw new ServiceUnavailableException('S3 is not configured');
    try {
      return await operation();
    } catch (error) {
      if (error instanceof Error && error.name === 'NotFound')
        throw new ConflictException('Upload not found in S3');
      throw new ServiceUnavailableException('S3 operation failed');
    }
  }

  /**
   * Generate the S3 key for a file version.
   * @param userId
   * @param folderId
   * @param versionId
   * @returns
   */
  key(userId: string, folderId: string, versionId: string) {
    return ['users', userId, 'folders', folderId, 'files', versionId].join('/');
  }

  /**
   * Generate a signed URL for uploading a file to S3.
   * @param key
   * @param file
   * @returns
   */
  async upload(key: string, file: FileMetadata) {
    const expiresIn = S3_TIMEOUT;
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: file.contentType,
      ContentLength: file.size,
      IfNoneMatch: '*',
    });
    const url = await this.run(() =>
      getSignedUrl(this.client, command, {
        expiresIn,
        signableHeaders: new Set([
          'content-type',
          'content-length',
          'if-none-match',
        ]),
      }),
    );
    return {
      url,
      expiresIn,
      headers: { 'Content-Type': file.contentType, 'If-None-Match': '*' },
    };
  }

  /**
   * Read an object from S3 into memory.
   * @param key
   * @returns
   */
  async read(key: string) {
    return this.run(async () => {
      const { Body } = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      if (!Body) throw new Error('Missing S3 body');
      return Buffer.from(await Body.transformToByteArray());
    });
  }

  /**
   * Delete all extracted images for a file in S3.
   * @param key
   */
  async removeImages(key: string) {
    await this.run(async () => {
      const pages = paginateListObjectsV2(
        { client: this.client, pageSize: 1000 },
        { Bucket: this.bucket, Prefix: key + '/images/' },
      );

      for await (const page of pages) {
        if (!page.Contents?.length) continue;

        const objects = page.Contents.map(({ Key }) => ({ Key }));
        const result = await this.client.send(
          new DeleteObjectsCommand({
            Bucket: this.bucket,
            Delete: { Objects: objects, Quiet: true },
          }),
        );

        // S3 can report individual failures even when the request succeeds.
        if (result.Errors?.length) {
          throw new Error('Some extracted images could not be deleted');
        }
      }
    });
  }

  /**
   * Write an object to S3, overwriting any existing object with the same key.
   * @param key
   * @param body
   * @param contentType
   */
  async write(key: string, body: Buffer | string, contentType: string) {
    await this.run(() =>
      this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
        }),
      ),
    );
  }

  /**
   * Confirm that an object exists in S3 with the expected metadata.
   * @param key
   * @param file
   * @returns
   */
  async confirm(key: string, file: FileMetadata) {
    const result = await this.run(() =>
      this.client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
      ),
    );
    if (
      result.ContentLength !== file.size ||
      result.ContentType !== file.contentType
    ) {
      throw new ConflictException('Uploaded file metadata does not match');
    }
  }

  /**
   * Generate a signed URL for downloading a file from S3.
   * @param key
   * @param name
   * @returns
   */
  async download(key: string, name: string) {
    const expiresIn = S3_TIMEOUT;
    const encoded = encodeURIComponent(name).replace(/'/g, '%27');
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ResponseContentDisposition: "attachment; filename*=UTF-8''" + encoded,
    });
    return {
      url: await this.run(() =>
        getSignedUrl(this.client, command, { expiresIn }),
      ),
      expiresIn,
    };
  }

  /**
   * Permanently delete one object in the unversioned bucket.
   * @param key
   */
  async remove(key: string) {
    await this.run(() =>
      this.client.send(
        new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
      ),
    );
  }
}
