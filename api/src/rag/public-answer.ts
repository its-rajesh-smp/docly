export function publicAnswer(text: string) {
  return text
    .replace(
      /(?:calculate_from_documents|gather_evidence)/gi,
      'document analysis',
    )
    .replace(
      /`*(?:functions\.)?(?:list|get)\\?[_-]tables(?:\(\))?`*/gi,
      'the document tables',
    )
    .replace(
      /`*(?:functions\.)?list\\?[_-]?files(?:\(\))?`*/gi,
      'the file list',
    )
    .replace(
      /`*(?:functions\.)?(?:search\\?[_-]?(?:folder|table|documents)|read\\?[_-]?page)(?:\(\))?`*/gi,
      'folder search',
    )
    .replace(
      /`*(?:functions\.)?summarize\\?[_-]?document(?:\(\))?`*/gi,
      'the document summary',
    );
}

// Hold the unfinished word so a tool identifier split across SSE chunks
// cannot briefly appear before the next chunk arrives.
export function answerStream(emit: (value: string) => void) {
  let tail = '';
  function flush() {
    if (tail) emit(publicAnswer(tail));
    tail = '';
  }
  return {
    flush,
    write(text: string) {
      tail += text;
      const word = tail.match(/[a-zA-Z_`\\().-]+$/)?.[0] ?? '';
      const incomplete = /[a-zA-Z`]/.test(word) ? word : '';
      const complete = tail.slice(0, tail.length - incomplete.length);
      if (complete) emit(publicAnswer(complete));
      tail = incomplete;
    },
  };
}
