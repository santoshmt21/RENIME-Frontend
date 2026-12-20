import { useState, type FormEvent, type KeyboardEvent } from "react";
import { ArrowUp, Sparkles } from "lucide-react";
import { Button } from "../common/Button";

interface ChatInputProps {
  onSend: (message: string) => void;
  disabled?: boolean;
}

export function ChatInput({ onSend, disabled = false }: ChatInputProps) {
  const [value, setValue] = useState("");

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    const message = value.trim();
    if (!message || disabled) return;
    onSend(message);
    setValue("");
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <form className="chat-composer" onSubmit={submit}>
      <Sparkles size={17} className="chat-composer__sparkle" />
      <textarea
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Ask about an anime, a character, or a mood..."
        rows={1}
        maxLength={500}
        disabled={disabled}
        aria-label="Your message"
      />
      <Button
        type="submit"
        className="chat-composer__submit"
        disabled={disabled || !value.trim()}
        aria-label="Send message"
      >
        <ArrowUp size={18} />
      </Button>
    </form>
  );
}
