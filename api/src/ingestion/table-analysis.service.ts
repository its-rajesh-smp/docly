import { Injectable, Logger } from '@nestjs/common';
import { generateText, Output } from 'ai';
import { z } from 'zod';
import { LlmService } from '../llm/llm.service.js';
import { PromptService } from '../prompts/prompt.service.js';
import { DocumentPageService } from './document-page.service.js';
import type { ExtractedPage, ExtractedTable } from './ingestion.types.js';

const tableAnalysisSchema = z.object({
  summary: z.string().trim().min(1),
  hasHeader: z.boolean(),
  suggestedHeaders: z.array(z.string().trim().nullable()),
});

@Injectable()
export class TableAnalysisService {
  private readonly logger = new Logger(TableAnalysisService.name);

  constructor(
    private readonly llm: LlmService,
    private readonly prompts: PromptService,
    private readonly documentPages: DocumentPageService,
  ) {}

  /**
   * Ask Gemini for a short summary and any missing headings in one call per table.
   * If a request fails, leave the extracted cells intact and continue with the next table.
   *
   * @param pages Extracted PDF pages in document order.
   * @param pageIds Database IDs for the same pages in the same order.
   */
  async analyze(pages: ExtractedPage[], pageIds: string[]) {
    const model = this.llm.languageModel;

    if (!model) return;

    const prompt = this.prompts.get('table-summary');

    for (const [index, page] of pages.entries()) {
      for (const [tableIndex, table] of page.tables.entries()) {
        if (!table.rows.length) continue;

        const columnCount = table.rows[0].length;
        const input = {
          ...this.nearbyText(page, table),
          rowCount: table.rows.length,
          columnCount,
          sampleRows: this.sampleRows(table.rows),
        };

        try {
          const { output } = await generateText({
            model,
            system: prompt.system,
            prompt: `${prompt.user}\n\n${JSON.stringify(input)}`,
            output: Output.object({ schema: tableAnalysisSchema }),
            maxRetries: 0,
            abortSignal: AbortSignal.timeout(30000),
          });

          table.summary = output.summary;
          table.hasHeader = output.hasHeader;

          // A missing entry could shift every suggestion into the wrong column.
          const suggestions = output.suggestedHeaders.map(
            (label) => label || null,
          );

          if (suggestions.length === columnCount && suggestions.some(Boolean)) {
            table.suggestedHeaders = suggestions;
          }
        } catch (error) {
          const reason = error instanceof Error ? error.name : 'Unknown error';

          this.logger.warn(
            `Could not summarize table ${tableIndex + 1} on page ${page.pageNumber} (${reason})`,
          );
        }
      }

      if (page.tables.some((table) => table.summary)) {
        await this.documentPages.saveTableAnalysis(pageIds[index], page);
      }
    }
  }

  /**
   * Send the first five and last three rows. Small tables only need one copy of each row.
   * @param rows Original cell values in display order.
   */
  private sampleRows(rows: string[][]) {
    const sample =
      rows.length <= 8 ? rows : [...rows.slice(0, 5), ...rows.slice(-3)];

    // Limit long descriptions in a cell without changing the stored row.
    return sample.map((row) => row.map((cell) => cell.slice(0, 200)));
  }

  /**
   * Look for captions, headings and notes in the same column as the table.
   * Exclude other tables and text more than 120 PDF points away.
   * @param page Page containing the surrounding text blocks.
   * @param table Table whose position determines which text is relevant.
   */
  private nearbyText(page: ExtractedPage, table: ExtractedTable) {
    const above: { distance: number; text: string }[] = [];
    const below: { distance: number; text: string }[] = [];

    if (!table.bounds) return { above: [], below: [] };

    const [left, top, right, bottom] = table.bounds;

    page.textBlocks.forEach(({ bbox, lines }) => {
      const { x, y, w, h } = bbox;

      if (x + w <= left || x >= right) return;

      const before = top - (y + h);
      const after = y - bottom;
      const distance = Math.max(before, after);

      if (distance < 0 || distance > 120) return;

      const insideTable = page.tables.some(({ bounds }) => {
        if (!bounds) return false;

        const [x0, y0, x1, y1] = bounds;
        const center = y + h / 2;

        return x < x1 && x + w > x0 && center >= y0 && center <= y1;
      });

      if (insideTable) return;

      const text = lines
        .map((line) => line.text)
        .join(' ')
        .trim();

      if (!text) return;

      if (before >= 0) {
        above.push({ distance, text: text.slice(-350) });
      } else {
        below.push({ distance, text: text.slice(0, 350) });
      }
    });

    above.sort((a, b) => b.distance - a.distance);
    below.sort((a, b) => a.distance - b.distance);

    return {
      above: above.slice(-3).map((block) => block.text),
      below: below.slice(0, 2).map((block) => block.text),
    };
  }
}
