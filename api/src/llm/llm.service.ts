import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EmbeddingModel, LanguageModel } from 'ai';
import type { Env } from '../config/env.js';

@Injectable()
export class LlmService {
  readonly visionModel?: LanguageModel;
  readonly embeddingModel?: Exclude<EmbeddingModel, string>;

  constructor(config: ConfigService<Env, true>) {
    const apiKey = config.get('GEMINI_API_KEY', { infer: true });

    if (!apiKey) return;

    const google = createGoogleGenerativeAI({ apiKey });
    const modelId = config.get('GEMINI_VISION_MODEL', { infer: true });

    this.visionModel = google(modelId);
    this.embeddingModel = google.embeddingModel('gemini-embedding-2');
  }
}
