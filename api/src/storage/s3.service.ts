import {
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { S3Repository, type FileMetadata } from './s3.repository.js';
import { buildStorageKey } from './utils/storage.util.js';

const S3_TIMEOUT = 300; // seconds

@Injectable()
export class S3Service {
  constructor(private readonly repository: S3Repository) {}

  /**
   * Checks storage configuration and maps S3 failures to HTTP exceptions.
   * @param operation Storage operation to execute.
   * @throws ConflictException if S3 reports a missing upload.
   * @throws ServiceUnavailableException if storage is unconfigured or the operation fails.
   */
  private async run<T>(operation: () => Promise<T>): Promise<T> {
    if (!this.repository.isConfigured())
      throw new ServiceUnavailableException('S3 is not configured');
    try {
      return await operation();
    } catch (error) {
      if (error instanceof Error && error.name === 'NotFound')
        throw new ConflictException('Upload not found in S3');
      throw new ServiceUnavailableException('S3 operation failed');
    }
  }

  readonly key = buildStorageKey;

  /**
   * Limit visual evidence before downloading because derived objects have
   * no upload-size record of their own.
   * @param key Image key checked against the active version by retrieval.
   * @throws If storage is unavailable or the object changes during the read.
   */
  async readImage(key: string) {
    const { size, contentType } = await this.run(() =>
      this.repository.metadata(key),
    );

    if (
      !size ||
      size > 5 * 1024 * 1024 ||
      !contentType ||
      !['image/png', 'image/jpeg', 'image/webp'].includes(contentType)
    ) {
      return null;
    }

    const bytes = await this.read(key, size);

    return { bytes, contentType };
  }

  /**
   * Reads a confirmed upload for server-side processing.
   * @param key Storage key of the verified version.
   * @param size Expected number of bytes.
   * @throws ServiceUnavailableException if the object cannot be read.
   */
  read(key: string, size: number) {
    return this.run(() => this.repository.read(key, size));
  }

  /**
   * Stores an extracted image or Markdown report in the configured bucket.
   * @param key Object key under the source version.
   * @param bytes Object contents.
   * @param contentType Object MIME type.
   * @throws ServiceUnavailableException if storage fails.
   */
  write(key: string, bytes: Buffer, contentType: string) {
    return this.run(() => this.repository.write(key, bytes, contentType));
  }

  /**
   * Returns a signed PUT URL, its lifetime in seconds and the required request headers.
   * @param key S3 object key for the file version.
   * @param file Expected file size in bytes and MIME type.
   * @throws ServiceUnavailableException if storage is unconfigured or the operation fails.
   */
  async upload(key: string, file: FileMetadata) {
    const expiresIn = S3_TIMEOUT;
    const url = await this.run(() =>
      this.repository.signUpload(key, file, expiresIn),
    );
    return {
      url,
      expiresIn,
      headers: { 'Content-Type': file.contentType, 'If-None-Match': '*' },
    };
  }

  /**
   * Checks the stored size and content type against the pending upload.
   * @param key S3 object key for the file version.
   * @param file Expected file size in bytes and MIME type.
   * @throws ConflictException if the object is missing or its metadata differs.
   * @throws ServiceUnavailableException if storage is unconfigured or the operation fails.
   */
  async confirm(key: string, file: FileMetadata) {
    const result = await this.run(() => this.repository.metadata(key));
    if (result.size !== file.size || result.contentType !== file.contentType) {
      throw new ConflictException('Uploaded file metadata does not match');
    }
  }

  /**
   * Returns a signed attachment URL and its lifetime in seconds.
   * @param key S3 object key for the file version.
   * @param name Filename suggested to the browser.
   * @throws ServiceUnavailableException if storage is unconfigured or the operation fails.
   */
  async download(key: string, name: string) {
    const expiresIn = S3_TIMEOUT;
    const url = await this.run(() =>
      this.repository.signDownload(key, name, expiresIn),
    );
    return { url, expiresIn };
  }

  /**
   * Removes one stored object by its version-specific key.
   * @param key S3 object key for the file version.
   * @throws ServiceUnavailableException if storage is unconfigured or the operation fails.
   */
  async remove(key: string) {
    await this.run(() => this.repository.remove(key));
  }
}
