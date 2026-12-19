export type ChatOptions = {
  onInventory?: (ids: string[]) => void;
  history?: { question: string; answer: string }[];
  signal?: AbortSignal;
  emit?: (event: 'status' | 'delta', value: string) => void;
};
export type Result<T> = { answer: string; citations: T[] };

export interface Hit {
  heading?: string;
  distance?: number;
  fileId: string;
  name: string;
  position: number;
  kind: 'text' | 'table' | 'image';
  content: string;
  metadata: {
    imageKey?: string;
    markdown?: string;
    pageNumber?: number;
    firstPage?: number;
  };
}

export type DocumentPart = {
  kind: 'text' | 'image' | 'table';
  content: string;
  metadata: object;
};
