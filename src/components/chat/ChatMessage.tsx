import { Bot, UserRound } from "lucide-react";
import type { AIResponse } from "../../types";
import { SourceCard } from "./SourceCard";

export interface ChatEntry {
  role: "user" | "assistant";
  content: string;
  result?: AIResponse;
}

interface ChatMessageProps {
  message: ChatEntry;
}

export function ChatMessage({ message }: ChatMessageProps) {
  const isAssistant = message.role === "assistant";
  const response = message.result;

  return (
    <article className={`chat-message ${isAssistant ? "chat-message--assistant" : "chat-message--user"}`}>
      <div className="chat-message__avatar">
        {isAssistant ? <Bot size={17} /> : <UserRound size={17} />}
      </div>
      <div className="chat-message__body">
        <span className="chat-message__name">
          {isAssistant ? "RENIME AI" : "You"}
        </span>
        <p>{message.content}</p>
        {Boolean(response?.sources?.length) && (
          <div className="chat-message__sources">
            <span className="eyebrow">Sources</span>
            {response?.sources.map((source) => (
              <SourceCard source={source} key={source.source_id} />
            ))}
          </div>
        )}
      </div>
    </article>
  );
}
