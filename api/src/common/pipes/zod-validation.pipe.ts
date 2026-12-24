import {
  BadRequestException,
  Injectable,
  type ArgumentMetadata,
  type PipeTransform,
} from '@nestjs/common';
import { z } from 'zod';

@Injectable()
export class ZodValidationPipe implements PipeTransform {
  /**
   * Validates input against the DTO's Zod schema when available.
   * @param value Incoming value to validate.
   * @param metadata Argument metadata that identifies the DTO schema.
   * @throws BadRequestException if the input fails schema validation.
   */
  transform(value: unknown, { metatype }: ArgumentMetadata) {
    if (
      !metatype ||
      !('schema' in metatype) ||
      !(metatype.schema instanceof z.ZodType)
    ) {
      return value;
    }

    const result = metatype.schema.safeParse(value);
    if (!result.success) {
      throw new BadRequestException(
        result.error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        })),
      );
    }

    return result.data;
  }
}
