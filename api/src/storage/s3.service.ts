import {
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { S3Repository, type FileMetadata } from './s3.repository.js';

const S3_TIMEOUT = 300; // seconds

@Injectable()
export class S3Service {
  constructor(private readonly repository: S3Repository) {}

  /**
   * Run an S3 operation and handle errors, throwing appropriate exceptions.
   * @param operation
   * @returns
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
   * Confirm that an object exists in S3 with the expected metadata.
   * @param key
   * @param file
   * @returns
   */
  async confirm(key: string, file: FileMetadata) {
    const result = await this.run(() => this.repository.metadata(key));
    if (result.size !== file.size || result.contentType !== file.contentType) {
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
    const url = await this.run(() =>
      this.repository.signDownload(key, name, expiresIn),
    );
    return { url, expiresIn };
  }

  /**
   * Permanently delete one object in the unversioned bucket.
   * @param key
   */
  async remove(key: string) {
    await this.run(() => this.repository.remove(key));
  }
}
