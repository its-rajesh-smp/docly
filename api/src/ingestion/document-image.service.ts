import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { generateText, Output } from 'ai';
import { LlmService } from '../llm/llm.service.js';
import { PromptService } from '../prompts/prompt.service.js';
import { S3Service } from '../storage/s3.service.js';
import { DocumentImageRepository } from './document-image.repository.js';
import {
  imageAnalysisSchema,
  type AnalyzedImage,
  type ExtractedPage,
  type ImageAnalysis,
} from './ingestion.types.js';

@Injectable()
export class DocumentImageService {
  private readonly logger = new Logger(DocumentImageService.name);

  constructor(
    private readonly repository: DocumentImageRepository,
    private readonly s3: S3Service,
    private readonly llm: LlmService,
    private readonly prompts: PromptService,
  ) {}

  /**
   * Collect one copy of each image for upload and analysis, in page order.
   * @param pages PDF pages after filtering and duplicate detection.
   */
  private collectCandidates(pages: ExtractedPage[]) {
    const candidates = new Map<string, ExtractedPage['images'][number]>();

    pages.forEach((page) => {
      page.images.forEach((image) => {
        if (image.status === 'candidate' && image.hash) {
          candidates.set(image.hash, image);
        }
      });
    });

    return candidates;
  }

  /**
   * Analyze each unique image once and attach its result to the debug report.
   * If one request fails, leave that image for the next reprocessing run.
   *
   * @param fileId The PDF that owns the saved images.
   * @param pages Extracted pages with the original PNGs still in memory.
   * @returns Existing and newly generated analyses with their image IDs.
   */
  async analyze(fileId: string, pages: ExtractedPage[]) {
    const records = await this.repository.findAnalyses(fileId);
    const byHash = new Map(records.map((record) => [record.hash, record]));
    const analyzed: AnalyzedImage[] = [];

    for (const [hash, image] of this.collectCandidates(pages)) {
      const record = byHash.get(hash);
      if (!record) continue;

      const existingAnalysis = imageAnalysisSchema.safeParse(record.analysis);

      try {
        const analysis = existingAnalysis.success
          ? existingAnalysis.data
          : await this.analyzeImage(image.pngBase64);

        if (!analysis) continue;

        if (!existingAnalysis.success) {
          await this.repository.saveAnalysis(record.id, analysis);
        }

        image.analysis = analysis;
        analyzed.push({ imageId: record.id, hash, analysis });
      } catch (error) {
        // SDK errors can contain the request body, including the original PNG.
        const reason = error instanceof Error ? error.name : 'Unknown error';

        this.logger.warn(`Image analysis failed for ${record.id} (${reason})`);
      }
    }

    return analyzed;
  }

  /**
   * Describe an image and copy any readable text, including handwriting.
   * @param pngBase64 The PNG encoded as base64 without a data URL prefix.
   * @returns The description and transcript, or null when Gemini is disabled.
   * @throws If Gemini fails or returns an invalid analysis.
   */
  private async analyzeImage(pngBase64: string): Promise<ImageAnalysis | null> {
    if (!this.llm.visionModel) return null;

    const prompt = this.prompts.get('image-analysis');

    const result = await generateText({
      model: this.llm.visionModel,
      output: Output.object({ schema: imageAnalysisSchema }),
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(30000),
      system: prompt.system,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt.user },
            { type: 'file', data: pngBase64, mediaType: 'image/png' },
          ],
        },
      ],
    });

    return result.output;
  }

  /**
   * Write each unique PNG before opening the database transaction.
   * @param fileId Original file ID.
   * @param key Original PDF object key.
   * @param pages Pages with hashed and classified image placements.
   * @returns Metadata for the successfully stored images.
   */
  async upload(fileId: string, key: string, pages: ExtractedPage[]) {
    const images: Prisma.DocumentImageCreateManyInput[] = [];

    for (const [hash, image] of this.collectCandidates(pages)) {
      const { width, height } = image;
      const s3Key = `${key}/images/${hash}.png`;
      const bytes = Buffer.from(image.pngBase64, 'base64');

      await this.s3.write(s3Key, bytes, 'image/png');

      images.push({ fileId, hash, s3Key, width, height });
    }

    return images;
  }

  /**
   * Reconcile stored metadata without overwriting existing analysis.
   * @param fileId Original file ID.
   * @param images Uploaded image records.
   * @param tx Transaction shared with page replacement.
   */
  sync(
    fileId: string,
    images: Prisma.DocumentImageCreateManyInput[],
    tx: Prisma.TransactionClient,
  ) {
    return this.repository.sync(fileId, images, tx);
  }
}
