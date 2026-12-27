import { Injectable } from '@nestjs/common';
import type { AnalyzedImage, ExtractedPage } from './ingestion.types.js';
import { TextChunkingService } from './text-chunking.service.js';

export interface ImageChunk {
  pageNumber: number;
  content: string;
  tokenCount: number;
  metadata: {
    imageId: string;
    hash: string;
    pageNumbers: number[];
    partIndex: number;
    overlapTokens: number;
  };
}

@Injectable()
export class ImageChunkingService {
  constructor(private readonly text: TextChunkingService) {}

  /**
   * Embed the description and transcript once per image, even when it appears
   * on several pages. The first page is the main citation.
   *
   * @param pages Pages containing embedded images and rendered vector graphics.
   * @param images One successful analysis per unique image.
   * @returns Chunks with all the pages where each image is visible.
   */
  chunk(pages: ExtractedPage[], images: AnalyzedImage[]): ImageChunk[] {
    const references = new Map<string, Set<number>>();

    pages.forEach(({ pageNumber, images }) => {
      images.forEach(({ hash, status }) => {
        if (!hash || status === 'filtered') return;

        const numbers = references.get(hash) ?? new Set<number>();

        numbers.add(pageNumber);
        references.set(hash, numbers);
      });
    });

    return images.flatMap(({ imageId, hash, analysis }) => {
      const pageNumbers = [...(references.get(hash) ?? [])];

      if (!pageNumbers.length) return [];

      const transcript = analysis.transcription.trim();
      const content = transcript
        ? `Summary: ${analysis.summary}\n\nTranscription: ${transcript}`
        : `Summary: ${analysis.summary}`;

      const parts = this.text.chunkContent(content, pageNumbers[0]);

      return parts.map(({ overlapTokens, ...part }, partIndex) => ({
        ...part,
        metadata: { imageId, hash, pageNumbers, partIndex, overlapTokens },
      }));
    });
  }
}
