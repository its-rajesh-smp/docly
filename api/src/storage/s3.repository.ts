import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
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
   * Reads the object bytes for ingestion, checking the expected upload size.
   * @param key Storage key of the verified version.
   * @param size Expected number of bytes.
   */
  async read(key: string, size: number) {
    const result = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    if (!result.Body || result.ContentLength !== size) {
      if (result.Body && 'destroy' in result.Body) result.Body.destroy();
      throw new Error('Unexpected object size');
    }
    return Buffer.from(await result.Body.transformToByteArray());
  }

  /**
   * Writes a derived object directly from the API.
   * @param key Object key under the source version.
   * @param bytes Extracted image bytes.
   * @param contentType Image MIME type.
   */
  async write(key: string, bytes: Buffer, contentType: string) {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: bytes,
        ContentType: contentType,
      }),
    );
  }

  /**
   * Signs a PUT with the expected size, content type and a condition preventing overwrites.
   * @param key S3 object key for the file version.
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
   * @param key S3 object key for the file version.
   */
  async metadata(key: string) {
    const result = await this.client.send(
      new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    return { size: result.ContentLength, contentType: result.ContentType };
  }

  /**
   * Signs a GET that serves the object as an attachment with the supplied filename.
   * @param key S3 object key for the file version.
   * @param name Filename suggested to the browser.
   * @param expiresIn URL lifetime in seconds.
   */
  signDownload(key: string, name: string, expiresIn: number) {
    const encoded = encodeURIComponent(name).replace(/'/g, '%27');
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ResponseContentDisposition: "attachment; filename*=UTF-8''" + encoded,
    });
    return getSignedUrl(this.client, command, { expiresIn });
  }

  /**
   * Deletes the object identified by its key from the configured bucket.
   * @param key S3 object key for the file version.
   */
  async remove(key: string) {
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
    );
  }
}
