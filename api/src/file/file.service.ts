import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { FolderService } from '../folder/folder.service.js';
import { IngestionService } from '../ingestion/ingestion.service.js';
import { imageAnalysisSchema } from '../ingestion/ingestion.types.js';
import { S3Service } from '../storage/s3.service.js';
import type { UploadFileDto } from './file.dto.js';
import { FileRepository } from './file.repository.js';
import { buildPreviewPages } from './utils/file.util.js';
import { DebugService } from '../debug/debug.service.js';

@Injectable()
export class FileService {
  constructor(
    private readonly repository: FileRepository,
    private readonly s3: S3Service,
    private readonly folder: FolderService,
    private readonly ingestion: IngestionService,
    private readonly debug: DebugService,
  ) {}

  /**
   * Reserves one file and returns the signed S3 PUT request.
   * @param userId Signed-in user.
   * @param folderId Destination folder.
   * @param dto File name and expected object metadata.
   * @throws ConflictException when the folder already contains this name.
   */
  async upload(userId: string, folderId: string, dto: UploadFileDto) {
    await this.folder.assertExists(userId, folderId);

    const id = uuidv4();
    const s3Key = this.s3.key(userId, folderId, id);

    // Sign first so storage configuration errors cannot leave a reserved name.
    const signed = await this.s3.upload(s3Key, dto);

    const file = await this.repository.create({
      ...dto,
      id,
      userId,
      folderId,
      s3Key,
    });

    return { file, ...signed };
  }

  /**
   * Lists uploads in an owned folder.
   * @param userId Signed-in user.
   * @param folderId Folder to list.
   */
  async list(userId: string, folderId: string) {
    await this.folder.assertExists(userId, folderId);

    return this.repository.list(userId, folderId);
  }

  /**
   * Verifies the S3 object once, allowing clients to retry a lost response.
   * @param userId Signed-in user.
   * @param folderId Containing folder.
   * @param fileId File to verify.
   * @throws ConflictException when S3 metadata differs from the request.
   */
  async complete(userId: string, folderId: string, fileId: string) {
    const { s3Key, ...file } = await this.findOrThrow(userId, folderId, fileId);

    if (file.uploadedAt) return file;

    await this.s3.confirm(s3Key, file);

    if (file.contentType === 'application/pdf') {
      await this.processPdf(fileId, s3Key, file.name);
    }

    return this.repository.complete(userId, folderId, fileId);
  }

  /**
   * Persist the extracted document and refresh its debug report.
   * @param fileId Original file ID.
   * @param key Verified source object key.
   * @param name Original display name.
   */
  private async processPdf(fileId: string, key: string, name: string) {
    const bytes = await this.s3.read(key);
    const { pages } = this.ingestion.extractPdf(bytes);

    await this.ingestion.store(fileId, key, pages);
    await this.debug.save(key, name, pages);
  }

  /**
   * Check access and eligibility for both ingestion actions.
   * @param userId Signed-in user.
   * @param folderId Containing folder.
   * @param fileId Original PDF identifier.
   * @throws ConflictException for pending uploads and unsupported formats.
   */
  private async verifiedPdf(userId: string, folderId: string, fileId: string) {
    const file = await this.findOrThrow(userId, folderId, fileId);

    if (!file.uploadedAt) throw new ConflictException('Upload is pending');

    if (file.contentType !== 'application/pdf') {
      throw new ConflictException('Ingestion requires a PDF');
    }

    return file;
  }

  /**
   * Return ordered page text, visible image placements and table cells.
   * @param userId Signed-in user.
   * @param folderId Containing folder.
   * @param fileId Original PDF identifier.
   */
  async preview(userId: string, folderId: string, fileId: string) {
    const file = await this.verifiedPdf(userId, folderId, fileId);

    const [records, byHash, pdf] = await Promise.all([
      this.repository.previewPages(fileId),
      this.signedPreviewImages(fileId),
      this.s3.preview(file.s3Key),
    ]);

    const pages = buildPreviewPages(records, byHash);

    return {
      name: file.name,
      pdfUrl: pdf.url,
      expiresIn: pdf.expiresIn,
      pages,
    };
  }

  /**
   * Share one signed URL and summary across all pages that use the same image.
   * @param fileId ID of the verified PDF owned by the caller.
   * @returns Preview images indexed by their SHA-256 digest.
   */
  private async signedPreviewImages(fileId: string) {
    const assets = await this.repository.previewImages(fileId);

    const signed = await Promise.all(
      assets.map(async ({ s3Key, analysis, ...image }) => {
        const { url } = await this.s3.preview(s3Key);
        const summary =
          imageAnalysisSchema.safeParse(analysis).data?.summary ?? null;

        return { ...image, url, summary };
      }),
    );

    return new Map(signed.map((image) => [image.hash, image]));
  }

  /**
   * Sign the most recent ingestion report for download.
   * @param userId Signed-in user.
   * @param folderId Containing folder.
   * @param fileId Original PDF identifier.
   */
  async downloadDebug(userId: string, folderId: string, fileId: string) {
    const file = await this.verifiedPdf(userId, folderId, fileId);
    const name = file.name.replace(/\.pdf$/i, '') + '_debug.md';

    return this.debug.download(file.s3Key, name);
  }

  /**
   * Run extraction again without changing the upload timestamp.
   * @param userId Signed-in user.
   * @param folderId Containing folder.
   * @param fileId Original PDF identifier.
   */
  async reprocess(userId: string, folderId: string, fileId: string) {
    const file = await this.verifiedPdf(userId, folderId, fileId);

    await this.processPdf(fileId, file.s3Key, file.name);
  }

  /**
   * Signs a temporary download for a verified file.
   * @param userId Signed-in user.
   * @param folderId Containing folder.
   * @param fileId Requested file.
   * @throws ConflictException while the upload is pending.
   */
  async download(userId: string, folderId: string, fileId: string) {
    const file = await this.findOrThrow(userId, folderId, fileId);

    if (!file.uploadedAt) throw new ConflictException('Upload is pending');

    return this.s3.download(file.s3Key, file.name);
  }

  /**
   * Renames a file within its folder.
   * @param userId Signed-in user.
   * @param folderId Containing folder.
   * @param fileId File to rename.
   * @param name New display name.
   * @throws ConflictException when another file already uses this name.
   */
  rename(userId: string, folderId: string, fileId: string, name: string) {
    return this.repository.rename(userId, folderId, fileId, name);
  }

  /**
   * Deletes the object first so failed S3 requests can be retried.
   * @param userId Signed-in user.
   * @param folderId Containing folder.
   * @param fileId Pending or completed file.
   */
  async remove(userId: string, folderId: string, fileId: string) {
    const file = await this.findOrThrow(userId, folderId, fileId);

    if (file.contentType === 'application/pdf') {
      await this.s3.removeArtifacts(file.s3Key);
    }

    await this.s3.remove(file.s3Key);

    await this.repository.remove(userId, folderId, fileId);
  }

  /**
   * Checks ownership before any storage operation.
   * @param userId Signed-in user.
   * @param folderId Containing folder.
   * @param fileId Requested file.
   * @throws NotFoundException if the file is outside the user's folder or missing.
   */
  private async findOrThrow(userId: string, folderId: string, fileId: string) {
    const file = await this.repository.find(userId, folderId, fileId);

    if (!file) throw new NotFoundException('File not found');

    return file;
  }
}
