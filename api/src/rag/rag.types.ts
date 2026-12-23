export type ChatOptions = {
  onInventory?: (ids: string[]) => void;
  history?: { question: string; answer: string }[];
  signal?: AbortSignal;
  emit?: (event: 'status' | 'delta', value: string) => void;
};
export type Result = { answer: string; sourceFileIds: string[] };

export interface Hit {
  heading?: string;
  distance?: number;
  fileId: string;
  /** Used to validate the storage path for extracted images. */
  versionId: string;
  name: string;
  position: number;
  kind: 'text' | 'table' | 'image';
  content: string;
  metadata: {
    imageKey?: string;
    evidence?: string;
    pageNumber?: number;
    firstPage?: number;
  };
}

export type DocumentPart = {
  kind: 'text' | 'image' | 'table';
  content: string;
  metadata: object;
};
