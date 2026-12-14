import {
  Injectable,
  ConflictException,
  ServiceUnavailableException,
  OnModuleDestroy,
} from '@nestjs/common';
import {
  S3Client,
  PutObjectCommand,
  HeadObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { UploadFileDto } from './dto/file.dto.js';

@Injectable()
export class S3Service implements OnModuleDestroy {
  private readonly bucket = process.env.AWS_BUCKET_NAME;
  private readonly client = new S3Client({
    region: process.env.AWS_REGION,
    requestChecksumCalculation: 'WHEN_REQUIRED',
  });

  /** Derive a stable storage key independent of display name. */
  key(userId: string, folderId: string, id: string) {
    return ['users', userId, 'folders', folderId, 'files', id].join('/');
  }

  /** Bind the upload to one key, exact byte count, and media type. */
  async upload(key: string, file: UploadFileDto) {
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
    await this.run(async () => {
      const manifest = await this.client
        .send(
          new GetObjectCommand({ Bucket: this.bucket, Key: key + '/rag.json' }),
        )
        .catch((error: unknown) => {
          if (error instanceof Error && error.name === 'NoSuchKey') return null;
          throw error;
        });
      if (!manifest?.Body) return;
      const { images } = JSON.parse(
        await manifest.Body.transformToString(),
      ) as { images: { imageKey?: string }[] };
      for (const { imageKey } of images) {
        if (imageKey?.startsWith(key + '/images/')) await this.remove(imageKey);
      }
    });
  }

  async writeJson(key: string, value: unknown) {
    await this.write(key, JSON.stringify(value), 'application/json');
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
  async confirm(key: string, file: UploadFileDto) {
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

  /** Delete the current object before removing its database reference. */
  async remove(key: string) {
    await this.run(() =>
      this.client.send(
        new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
      ),
    );
  }

  private async run<T>(operation: () => Promise<T>): Promise<T> {
    if (!this.bucket || !process.env.AWS_REGION)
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
