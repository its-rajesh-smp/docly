import { Injectable } from '@nestjs/common';
import { countTokens } from 'gpt-tokenizer/encoding/cl100k_base';
import type { ExtractedPage, TextLine } from './ingestion.types.js';

export const MAX_TOKENS = 800;
const OVERLAP = 80;
const TARGET = MAX_TOKENS - OVERLAP;
const tokenOptions = { disallowedSpecial: new Set<string>() };

interface Paragraph {
  text: string;
  blockIndex: number;
}

export interface TextChunk {
  pageNumber: number;
  content: string;
  tokenCount: number;
  metadata: { blockIndices: number[]; overlapTokens: number };
}

@Injectable()
export class TextChunkingService {
  private readonly sentences = new Intl.Segmenter('en', {
    granularity: 'sentence',
  });

  /**
   * Split PDF text into chunks locally. Start fresh on each page so a search
   * result points to one page, even when a paragraph continues on the next.
   *
   * 1. Join wrapped lines into paragraphs. Start a new paragraph at a blank
   *    line, a new MuPDF text block, or a table. Skip lines whose center
   *    falls inside a detected table.
   * 2. Group whole paragraphs, aiming for 720 tokens of new text per chunk.
   *    Keep a single paragraph intact if it fits within 800 tokens.
   * 3. Split longer paragraphs at sentence boundaries. If a sentence is still
   *    too long, split at a space or, as a last resort, between characters.
   * 4. When space allows, prepend up to 80 tokens of whole words from the
   *    previous chunk's last paragraph. The 800-token limit includes overlap.
   *
   * Token counts use the local cl100k_base tokenizer and may differ from Gemini's.
   *
   * @param pages Extracted pages in reading order.
   * @returns Chunks in file order with page numbers, source block indices,
   * total token counts and overlap token counts.
   */
  chunk(pages: ExtractedPage[]): TextChunk[] {
    return pages.flatMap((page) =>
      this.groupParagraphs(page.pageNumber, this.paragraphs(page)),
    );
  }

  /**
   * Keep a summary and transcript together unless they exceed the text limit.
   * @param content Text describing one image, including any readable words.
   * @param pageNumber First page where the image appears.
   * @returns Text parts with token counts and overlap, without PDF text block references.
   */
  chunkContent(content: string, pageNumber: number) {
    const parts = this.splitLongParagraph(content).map((text, blockIndex) => ({
      text,
      blockIndex,
    }));

    return this.groupParagraphs(pageNumber, parts).map((chunk) => ({
      pageNumber,
      content: chunk.content,
      tokenCount: chunk.tokenCount,
      overlapTokens: chunk.metadata.overlapTokens,
    }));
  }

  /**
   * Combine paragraphs within the token budget and overlap adjacent chunks.
   * @param pageNumber Page to cite for this content.
   * @param paragraphs Paragraphs already split to fit the maximum chunk size.
   */
  private groupParagraphs(pageNumber: number, paragraphs: Paragraph[]) {
    const chunks: TextChunk[] = [];
    let group: Paragraph[] = [];
    let previous: Paragraph[] = [];
    let size = 0;

    for (const paragraph of paragraphs) {
      const tokens = this.tokens(paragraph.text);

      // Leave room for a blank line between paragraphs.
      if (group.length && size + 2 + tokens > TARGET) {
        chunks.push(this.buildChunk(pageNumber, group, previous));
        previous = group;
        group = [];
        size = 0;
      }

      group.push(paragraph);
      size += tokens + 2;
    }

    if (group.length) {
      chunks.push(this.buildChunk(pageNumber, group, previous));
    }

    return chunks;
  }

  /**
   * Join wrapped lines until a blank line, a table or the end of a text block.
   * @param page Page with text and table coordinates from MuPDF.
   */
  private paragraphs(page: ExtractedPage) {
    const paragraphs: Paragraph[] = [];

    page.textBlocks.forEach((block, blockIndex) => {
      let lines: string[] = [];

      const flush = () => {
        if (!lines.length) return;

        const text = lines.join(' ');

        for (const part of this.splitLongParagraph(text)) {
          paragraphs.push({ text: part, blockIndex });
        }

        lines = [];
      };

      block.lines.forEach((line) => {
        const text = line.text.trim();

        if (!text || this.inTable(line, page)) {
          flush();
        } else {
          lines.push(text);
        }
      });

      flush();
    });

    return paragraphs;
  }

  /**
   * Avoid embedding a table cell again as ordinary paragraph text.
   * @param line Text line to check.
   * @param page Page containing the detected tables.
   */
  private inTable(line: TextLine, page: ExtractedPage) {
    const { x, y, w, h } = line.bbox;
    const centerX = x + w / 2;
    const centerY = y + h / 2;

    return page.tables.some(({ bounds }) => {
      if (!bounds) return false;

      const [left, top, right, bottom] = bounds;

      return (
        centerX >= left &&
        centerX <= right &&
        centerY >= top &&
        centerY <= bottom
      );
    });
  }

  /**
   * Split oversized paragraphs at sentence boundaries, then words, then Unicode characters.
   * @param text One paragraph with wrapped lines joined.
   */
  private splitLongParagraph(text: string) {
    if (this.tokens(text) <= MAX_TOKENS) return [text];

    const parts: string[] = [];
    let current = '';

    for (const { segment } of this.sentences.segment(text)) {
      if (current && this.tokens(current + segment) > TARGET) {
        parts.push(current.trim());
        current = '';
      }

      current += segment;

      while (this.tokens(current) > MAX_TOKENS) {
        const characters = Array.from(current.slice(0, 8192));
        const length = this.fittingLength(characters, 0, TARGET);
        const prefix = characters.slice(0, length).join('');
        const space = prefix.lastIndexOf(' ');
        const end = space > prefix.length / 2 ? space : prefix.length;

        parts.push(current.slice(0, end).trim());
        current = current.slice(end).trimStart();
      }
    }

    if (current.trim()) parts.push(current.trim());

    return parts.filter(Boolean);
  }

  /**
   * Carry over the last few words of the previous chunk when there is room.
   * @param pageNumber One-based PDF page number.
   * @param group New paragraphs to include.
   * @param previous Paragraphs in the preceding chunk on this page.
   */
  private buildChunk(
    pageNumber: number,
    group: Paragraph[],
    previous: Paragraph[],
  ): TextChunk {
    const body = group.map((part) => part.text).join('\n\n');
    const budget = Math.min(OVERLAP, MAX_TOKENS - this.tokens(body) - 2);
    const source = previous.at(-1);
    let overlap = '';

    if (source && budget > 0) {
      const words = source.text.split(/\s+/).slice(-OVERLAP);

      for (const word of words.reverse()) {
        const next = overlap ? word + ' ' + overlap : word;

        if (this.tokens(next) > budget) break;

        overlap = next;
      }
    }

    const content = overlap ? overlap + '\n\n' + body : body;
    const blocks = group.map((part) => part.blockIndex);

    if (source && overlap) blocks.unshift(source.blockIndex);

    return {
      pageNumber,
      content,
      tokenCount: this.tokens(content),
      metadata: {
        blockIndices: [...new Set(blocks)],
        overlapTokens: this.tokens(overlap),
      },
    };
  }

  /**
   * Find a split that fits the token budget without cutting a Unicode character in half.
   * @param characters Text split into Unicode code points.
   * @param offset First character still to include.
   * @param budget Tokens available for this part.
   */
  fittingLength(characters: string[], offset: number, budget: number) {
    let low = 1;
    let high = Math.min(8192, characters.length - offset);

    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      const candidate = characters.slice(offset, offset + middle).join('');

      if (this.tokens(candidate) <= budget) {
        low = middle;
      } else {
        high = middle - 1;
      }
    }

    return low;
  }

  /**
   * Estimate size locally so chunking never needs a network request.
   * @param text PDF text, including any literal tokenizer control strings.
   */
  tokens(text: string) {
    return countTokens(text, tokenOptions);
  }
}
