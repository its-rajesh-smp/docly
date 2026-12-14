import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { PrismaService } from '../database/prisma.service.js';
import { S3Service } from './s3.service.js';
import type { UploadFileDto } from './dto/file.dto.js';

@Injectable()
export class FilesService {
  constructor(
    private readonly db: PrismaService,
    private readonly s3: S3Service,
  ) {}

  /** Reserve a fresh ID only after checking the parent folder. */
  async upload(userId: string, folderId: string, dto: UploadFileDto) {
    await this.checkFolder(userId, folderId);
    const id = uuidv4();
    const signed = await this.s3.upload(this.s3.key(userId, folderId, id), dto);
    const file = await this.db.file.create({ data: { ...dto, id, folderId } });
    return { file, ...signed };
  }

  /** List ready and pending files so incomplete uploads can be removed. */
  async list(userId: string, folderId: string) {
    await this.checkFolder(userId, folderId);
    return this.db.file.findMany({
      where: { folderId, folder: { userId } },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Confirm uploads idempotently after S3 accepts the PUT. */
  async complete(userId: string, id: string) {
    const file = await this.owned(userId, id);
    if (file.uploadedAt) return file;
    await this.s3.confirm(this.s3.key(userId, file.folderId, id), file);
    return this.db.file.update({
      where: { id, folder: { userId } },
      data: { uploadedAt: new Date(), indexStatus: 'INDEXING' },
    });
  }

  /** Queue older uploads or retry unsuccessful indexing. */
  async index(userId: string, id: string) {
    const file = await this.owned(userId, id);
    if (!file.uploadedAt) throw new ConflictException('Upload is pending');
    if (file.indexStatus === 'READY' || file.indexStatus === 'INDEXING')
      return file;
    return this.db.file.update({
      where: { id, folder: { userId } },
      data: { indexStatus: 'INDEXING', indexError: null },
    });
  }

  /** Issue a short-lived URL only for confirmed files. */
  async download(userId: string, id: string) {
    const file = await this.owned(userId, id);
    if (!file.uploadedAt) throw new ConflictException('Upload is pending');
    return this.s3.download(this.s3.key(userId, file.folderId, id), file.name);
  }

  /** Rename metadata without changing the storage key. */
  async rename(userId: string, id: string, name: string) {
    await this.owned(userId, id);
    return this.db.file.update({
      where: { id, folder: { userId } },
      data: { name },
    });
  }

  /** Keep metadata available for retry if S3 deletion fails. */
  async remove(userId: string, id: string) {
    const file = await this.owned(userId, id);
    await this.s3.remove(this.s3.key(userId, file.folderId, id));
    await this.db.file.delete({ where: { id, folder: { userId } } });
  }

  private async checkFolder(userId: string, id: string) {
    const folder = await this.db.folder.findUnique({
      where: { id, userId },
      select: { id: true },
    });
    if (!folder) throw new NotFoundException('Folder not found');
  }

  private async owned(userId: string, id: string) {
    const file = await this.db.file.findUnique({
      where: { id, folder: { userId } },
    });
    if (!file) throw new NotFoundException('File not found');
    return file;
  }
}
