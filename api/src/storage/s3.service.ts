import type { Env } from '../config/env.js';
import { ConfigService } from '@nestjs/config';
import {
  Injectable,
  ConflictException,
  ServiceUnavailableException,
  OnModuleDestroy,
} from '@nestjs/common';
import {
  S3Client,
  ListObjectVersionsCommand,
  PutObjectCommand,
  HeadObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

type FileMetadata = { contentType: string; size: number };

@Injectable()
export class S3Service implements OnModuleDestroy {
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

  /** Derive a stable storage key independent of display name. */
  key(userId: string, folderId: string, id: string) {
    return ['users', userId, 'folders', folderId, 'files', id].join('/');
  }

  /** Bind the upload to one key, exact byte count, and media type. */
  async upload(key: string, file: FileMetadata) {
    const expiresIn = 300;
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

  async read(key: string) {
    return this.run(async () => {
      const { Body } = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      if (!Body) throw new Error('Missing S3 body');
      return Buffer.from(await Body.transformToByteArray());
    });
  }

  async removeImages(key: string) {
    await this.purge(key + '/images/', true);
  }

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

  /** Check S3 metadata before allowing downloads. */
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

  /** Use the current display name without moving the S3 object. */
  async download(key: string, name: string) {
    const expiresIn = 60;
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

  async remove(key: string) {
    await this.purge(key, false);
  }

  private async purge(prefix: string, descendants: boolean) {
    await this.run(async () => {
      // Drain one page at a time. Exact keys sort before their descendants.
      for (;;) {
        const page = await this.client.send(
          new ListObjectVersionsCommand({
            Bucket: this.bucket,
            Prefix: prefix,
          }),
        );
        const entries = [
          ...(page.Versions ?? []),
          ...(page.DeleteMarkers ?? []),
        ].filter((v) => descendants || v.Key === prefix);
        if (!entries.length) return;
        for (const { Key, VersionId } of entries) {
          if (!Key || !VersionId) throw new Error('Missing object version');
          await this.client.send(
            new DeleteObjectCommand({ Bucket: this.bucket, Key, VersionId }),
          );
        }
        if (!page.IsTruncated) return;
      }
    });
  }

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

  onModuleDestroy() {
    this.client.destroy();
  }
}
