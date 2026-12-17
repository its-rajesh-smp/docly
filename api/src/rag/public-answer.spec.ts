import { expect, it } from 'vitest';
import { answerStream, publicAnswer } from './public-answer.js';

it('cleans previous replies without altering sources or Markdown', () => {
  expect(publicAnswer('Check using `list_files` for **Rajesh** [1].')).toBe(
    'Check using the file list for **Rajesh** [1].',
  );
});
it.each([
  'list_files',
  'search_folder',
  'summarize_document',
  'LIST_FILES',
  'list\\_files',
  'functions.search_folder()',
])('never streams %s across chunk boundaries', (name) => {
  const text = 'Try `' + name + '` for Rajesh [1].';
  const chunks: string[] = [];
  const output = answerStream((value) => chunks.push(value));
  for (const char of text) output.write(char);
  output.flush();
  expect(chunks.join('')).toEqual(publicAnswer(text));
  expect(chunks.join('')).not.toContain(name);
});
