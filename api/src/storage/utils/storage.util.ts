/**
 * Builds a storage key from the owner, folder and immutable file ID.
 * @param userId ID of the signed-in user.
 * @param folderId ID of the containing folder.
 * @param fileId ID of the specific file.
 */
export function buildStorageKey(
  userId: string,
  folderId: string,
  fileId: string,
) {
  return ['users', userId, 'folders', folderId, 'files', fileId].join('/');
}
