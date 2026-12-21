/** Restrict thread operations to folders owned by the caller. */
export const threadScope = (userId: string, folderId: string) => ({
  folderId,
  folder: { userId },
});
