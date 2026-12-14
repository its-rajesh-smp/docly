import { CreateFolderDto } from './create-folder.dto.js';

export class UpdateFolderDto {
  static readonly schema = CreateFolderDto.schema
    .partial()
    .refine(
      (data) => Object.keys(data).length > 0,
      'Provide a name or description',
    );

  declare name?: string;
  declare description?: string;
}
