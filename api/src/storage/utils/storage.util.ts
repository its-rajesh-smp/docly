/**
 * Builds a storage key from the owner, folder and immutable version ID.
 * @param userId ID of the signed-in user.
 * @param folderId ID of the containing folder.
 * @param versionId ID of the specific file version.
 */
export function buildStorageKey(
  userId: string,
  folderId: string,
  versionId: string,
) {
  return ['users', userId, 'folders', folderId, 'files', versionId].join('/');
}
