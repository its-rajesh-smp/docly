import { geminiApiKey } from '../../config/env.js';
import { IMAGE_CAPTION_PROMPT, TABLE_SUMMARY_PROMPT } from '../rag.prompts.js';
import { Logger, ServiceUnavailableException } from '@nestjs/common';

const model = 'gemini-3.5-flash-lite';
const logger = new Logger('Gemini');

export async function describeImage(
  mimeType: string,
  data: string,
): Promise<string> {
  return generate(
    [
      {
        text: IMAGE_CAPTION_PROMPT,
      },
      { inlineData: { mimeType, data } },
    ],
    'Image captioning',
  );
}

export function summarizeTable(sample: string) {
  return generate(
    [
      {
        text: TABLE_SUMMARY_PROMPT,
      },
      { text: sample },
    ],
    'Table summarization',
  );
}

export async function generate(
  parts: object[],
  operation: string,
  instruction?: string,
) {
  const key = geminiApiKey();
  if (!key) throw new ServiceUnavailableException('Gemini is not configured');
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        signal: AbortSignal.timeout(45000),
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          systemInstruction: instruction
            ? { parts: [{ text: instruction }] }
            : undefined,
          contents: [
            {
              role: 'user',
              parts,
            },
          ],
        }),
      },
    );
    if (!response.ok) {
      logger.error({ model, status: response.status });
      throw new Error();
    }
    const result = (await response.json()) as {
      candidates?: {
        content?: { parts?: { text?: string; thought?: boolean }[] };
      }[];
    };
    const description = result.candidates?.[0]?.content?.parts
      ?.filter((part) => !part.thought)
      .map((part) => part.text)
      .join('')
      .trim();
    if (description) return description;
  } catch (error) {
    logger.warn({
      model,
      error: error instanceof Error ? error.name : 'Unknown',
    });
  }
  throw new ServiceUnavailableException(operation + ' failed.');
}
