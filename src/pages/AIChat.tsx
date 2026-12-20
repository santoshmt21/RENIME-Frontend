import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Bot, CircleHelp, Sparkles } from "lucide-react";
import { ChatInput } from "../components/chat/ChatInput";
import { ChatMessage, type ChatEntry } from "../components/chat/ChatMessage";
import { aiService } from "../services/ai.service";
import { getErrorMessage } from "../services/api";
import { useAuth } from "../hooks/useAuth";

const suggestions = [
  "What should I watch after a great mystery?",
  "Help me identify an anime from a plot",
  "Recommend something cozy and short",
];

export function AIChat() {
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);
  const { isAuthenticated } = useAuth();

  const chatMutation = useMutation({
    mutationFn: (question: string) => isAuthenticated
      ? aiService.personalizedChat(question)
      : aiService.chat(question),
    onSuccess: (result) => {
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: result.answer,
          result,
        },
      ]);
    },
    onError: (error) => {
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: getErrorMessage(error),
        },
      ]);
    },
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, chatMutation.isPending]);

  const send = (question: string) => {
    setMessages((current) => [...current, { role: "user", content: question }]);
    chatMutation.mutate(question);
  };

  return (
    <div className="chat-page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">YOUR ANIME-SAVVY COMPANION</p>
          <h1>Talk anime with RENIME</h1>
          <p>Find a title, compare stories, or get a recommendation that feels right.</p>
        </div>
        <span className="page-heading__icon"><Sparkles /></span>
      </header>
      <section className="chat-panel panel">
        <div className="chat-panel__top">
          <div className="chat-panel__status"><span /> RENIME AI is ready</div>
          <span className="chat-panel__hint"><CircleHelp size={14} /> Grounded in the catalog</span>
        </div>
        <div className="chat-thread" aria-live="polite">
          {!messages.length && (
            <div className="chat-welcome">
              <span className="chat-welcome__icon"><Bot size={24} /></span>
              <h2>Hey, what are we watching?</h2>
              <p>Ask me to find an anime, uncover a hidden gem, or explain a show without spoilers.</p>
              <div className="chat-welcome__suggestions">
                {suggestions.map((suggestion) => (
                  <button type="button" key={suggestion} onClick={() => send(suggestion)}>
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((message, index) => (
            <ChatMessage message={message} key={`${message.role}-${index}`} />
          ))}
          {chatMutation.isPending && (
            <div className="chat-thinking"><span /><span /><span /> RENIME is thinking</div>
          )}
          <div ref={bottomRef} />
        </div>
        <ChatInput onSend={send} disabled={chatMutation.isPending} />
        <p className="chat-disclaimer">RENIME can make mistakes. Check details against the sources.</p>
      </section>
    </div>
  );
}
