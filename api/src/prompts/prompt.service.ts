import { Injectable } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { z } from 'zod';

const promptSchema = z.object({
  version: z.number().int().positive(),
  system: z.string().trim().min(1),
  user: z.string().trim().min(1),
});

type Prompt = Readonly<z.infer<typeof promptSchema>>;

@Injectable()
export class PromptService {
  private readonly prompts = {
    'image-analysis': this.load('image-analysis.yml'),
    'table-summary': this.load('table-summary.yml'),
  };

  /**
   * Get a prompt that was loaded when the API started.
   * @param name The registered prompt name, without the file extension.
   */
  get(name: keyof typeof this.prompts): Prompt {
    return this.prompts[name];
  }

  /**
   * Read and validate a prompt once so requests never need to read the file.
   * @param filename The YAML file next to this service.
   * @throws If the file is missing or the prompt is invalid.
   */
  private load(filename: string): Prompt {
    const file = new URL(filename, import.meta.url);

    try {
      const yaml = readFileSync(file, 'utf8');

      return Object.freeze(promptSchema.parse(parse(yaml)));
    } catch (cause) {
      throw new Error(`Could not load prompt ${filename}`, { cause });
    }
  }
}
