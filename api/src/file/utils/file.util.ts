import type { FileVersionWithFile } from '../file.repository.js';

/**
 * Maps a version to the API response, keeping the stable file ID separate from the version ID.
 * @param version Version record with its parent file name.
 */
export function mapFileVersionToResponse(version: FileVersionWithFile) {
  return {
    id: version.fileId,
    versionId: version.id,
    folderId: version.folderId,
    name: version.file.name,
    version: version.version,
    size: version.size,
    contentType: version.contentType,
    isActive: version.isActive,
    uploadedAt: version.uploadedAt,
    createdAt: version.createdAt,
    updatedAt: version.updatedAt,
  };
}
