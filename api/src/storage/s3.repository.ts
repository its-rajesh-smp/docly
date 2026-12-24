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

  isConfigured() {
    return Boolean(this.bucket && this.region);
  }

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

  async metadata(key: string) {
    const result = await this.client.send(
      new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    return { size: result.ContentLength, contentType: result.ContentType };
  }

  signDownload(key: string, name: string, expiresIn: number) {
    const encoded = encodeURIComponent(name).replace(/'/g, '%27');
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ResponseContentDisposition: "attachment; filename*=UTF-8''" + encoded,
    });
    return getSignedUrl(this.client, command, { expiresIn });
  }

  async remove(key: string) {
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
    );
  }
}
