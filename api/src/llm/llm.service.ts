import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EmbeddingModel, LanguageModel } from 'ai';
import type { Env } from '../config/env.js';

@Injectable()
export class LlmService {
  readonly languageModel?: LanguageModel;
  readonly visionModel?: LanguageModel;
  readonly embeddingModel?: Exclude<EmbeddingModel, string>;

  constructor(config: ConfigService<Env, true>) {
    const apiKey = config.get('GEMINI_API_KEY', { infer: true });

    if (!apiKey) return;

    const google = createGoogleGenerativeAI({ apiKey });
    const languageModelId = config.get('GEMINI_LANGUAGE_MODEL', { infer: true });
    const visionModelId = config.get('GEMINI_VISION_MODEL', { infer: true });

    this.languageModel = google(languageModelId);
    this.visionModel = google(visionModelId);
    this.embeddingModel = google.embeddingModel('gemini-embedding-2');
  }
}
