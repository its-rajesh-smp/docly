import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { GeminiService } from './gemini.service.js';
import { retrieve } from './retrieve.js';

@Injectable()
export class ChatService {
  constructor(
    private db: PrismaService,
    private gemini: GeminiService,
  ) {}

  /** Do not silently answer from a partial index. */
  async check(userId: string, folderId: string) {
    const folder = await this.db.folder.findUnique({
      where: { id: folderId, userId },
      select: {
        files: {
          where: { uploadedAt: { not: null } },
          select: { indexStatus: true },
        },
      },
    });
    if (!folder) throw new NotFoundException('Folder not found');
    if (!folder.files.length)
      throw new ConflictException('Upload a document first.');
    if (folder.files.some((f) => f.indexStatus !== 'READY'))
      throw new ConflictException(
        'Finish indexing all uploaded files before asking a question.',
      );
  }

  /** Scope vector search to the authenticated folder before selecting excerpts. */
  async *ask(
    userId: string,
    folderId: string,
    question: string,
    signal: AbortSignal,
  ) {
    const [vector] = await this.gemini.vectors([question], signal);
    const sources = await retrieve(this.db, userId, folderId, question, vector);
    if (!sources.length) throw new Error('No passages');
    yield { sources };
    let received = false;
    for await (const text of this.gemini.answer(
      question,
      sources.map((s) => s.content),
      signal,
    )) {
      if (text.trim()) received = true;
      yield { text };
    }
    if (!received) throw new Error('Empty response');
    yield { done: true };
  }
}
