import type { TextStreamPart, ToolSet } from 'ai';
import type { AgentStream } from '../agent.service.js';

/**
 * Forwards generated text and tool progress to the chat client.
 * @param parts Events from the agent's full stream.
 * @param stream Listener for chat progress and text updates.
 * @throws Error if generation fails or is aborted.
 */
export async function forwardAgentEvents<Tools extends ToolSet>(
  parts: AsyncIterable<TextStreamPart<Tools>>,
  stream: AgentStream,
) {
  for await (const part of parts) {
    if (part.type === 'text-delta') {
      stream.emit('delta', part.text);
    } else if (part.type === 'tool-call') {
      stream.emit('status', 'Checking documents');
    } else if (part.type === 'error' || part.type === 'abort') {
      throw new Error('Generation interrupted');
    }
  }
}
