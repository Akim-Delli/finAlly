"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { api } from "@/lib/api";
import type { ChatMessage, ChatAction } from "@/lib/types";

interface ChatPanelProps {
  onTradeComplete?: () => void;
  onWatchlistChange?: () => void;
}

function ActionTag({ action }: { action: ChatAction }) {
  if (action.type === "trade") {
    const label = `${action.side?.toUpperCase()} ${action.quantity} ${action.ticker}`;
    return (
      <span
        className="chat-action-tag"
        title={action.message ?? label}
        style={{
          color: action.success
            ? "var(--accent-yellow)"
            : "var(--color-down)",
          borderColor: action.success
            ? "rgba(236,173,10,0.35)"
            : "rgba(218,54,51,0.35)",
          background: action.success
            ? "rgba(236,173,10,0.12)"
            : "rgba(218,54,51,0.12)",
        }}
      >
        {action.success ? "" : "FAILED: "}
        {label}
      </span>
    );
  }
  if (action.type === "watchlist") {
    const label = `${action.action?.toUpperCase()} ${action.ticker}`;
    return (
      <span className="chat-action-tag" title={action.message ?? label}>
        {label}
      </span>
    );
  }
  return null;
}

function MessageBubble({ msg }: { msg: ChatMessage }) {
  const isUser = msg.role === "user";
  return (
    <div className={isUser ? "chat-msg-user" : "chat-msg-assistant"}>
      <div
        style={{
          fontSize: "9px",
          color: "var(--text-muted)",
          marginBottom: "4px",
          letterSpacing: "0.06em",
          textTransform: "uppercase",
        }}
      >
        {isUser ? "You" : "FinAlly"}
      </div>
      <div
        style={{
          fontSize: "12px",
          lineHeight: 1.6,
          color: "var(--text-primary)",
          whiteSpace: "pre-wrap",
          wordBreak: "break-word",
        }}
      >
        {msg.content}
      </div>
      {msg.actions && msg.actions.length > 0 && (
        <div style={{ marginTop: "6px", display: "flex", flexWrap: "wrap", gap: "4px" }}>
          {msg.actions.map((a, i) => (
            <ActionTag key={i} action={a} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function ChatPanel({ onTradeComplete, onWatchlistChange }: ChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const sendMessage = useCallback(async () => {
    const text = input.trim();
    if (!text || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: text,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const resp = await api.sendChat(text);

      const hasTradeAction = resp.actions?.some((a) => a.type === "trade" && a.success);
      const hasWatchlistAction = resp.actions?.some(
        (a) => a.type === "watchlist" && a.success
      );

      const assistantMsg: ChatMessage = {
        id: resp.id,
        role: "assistant",
        content: resp.message,
        actions: resp.actions,
        created_at: resp.created_at,
      };
      setMessages((prev) => [...prev, assistantMsg]);

      if (hasTradeAction) onTradeComplete?.();
      if (hasWatchlistAction) onWatchlistChange?.();
    } catch (e) {
      const errMsg: ChatMessage = {
        id: `err-${Date.now()}`,
        role: "assistant",
        content: e instanceof Error ? e.message : "Failed to reach AI assistant.",
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, errMsg]);
    } finally {
      setLoading(false);
    }
  }, [input, loading, onTradeComplete, onWatchlistChange]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    },
    [sendMessage]
  );

  return (
    <div
      className="panel"
      style={{
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        height: "100%",
      }}
    >
      <div className="panel-header">AI Assistant</div>

      {/* Message history */}
      <div
        ref={scrollRef}
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "8px",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {messages.length === 0 && (
          <div
            style={{
              flex: 1,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "var(--text-muted)",
              fontSize: "11px",
              textAlign: "center",
              padding: "16px",
              lineHeight: 1.7,
            }}
          >
            Ask FinAlly to analyze your portfolio, suggest trades, or manage your watchlist.
          </div>
        )}

        {messages.map((msg) => (
          <MessageBubble key={msg.id} msg={msg} />
        ))}

        {loading && (
          <div
            style={{
              background: "rgba(32,157,215,0.08)",
              borderLeft: "2px solid var(--accent-blue)",
              padding: "8px 10px",
              borderRadius: "0 4px 4px 0",
              marginBottom: "8px",
            }}
          >
            <div
              style={{
                fontSize: "9px",
                color: "var(--text-muted)",
                marginBottom: "4px",
                letterSpacing: "0.06em",
                textTransform: "uppercase",
              }}
            >
              FinAlly
            </div>
            <span
              style={{
                fontSize: "11px",
                color: "var(--text-muted)",
                letterSpacing: "0.1em",
              }}
            >
              Thinking...
            </span>
          </div>
        )}
      </div>

      {/* Input area */}
      <div
        style={{
          borderTop: "1px solid var(--border-color)",
          padding: "6px 8px",
          display: "flex",
          gap: "6px",
          alignItems: "flex-end",
        }}
      >
        <textarea
          className="terminal-input"
          style={{
            flex: 1,
            resize: "none",
            height: "56px",
            lineHeight: 1.5,
          }}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask FinAlly... (Enter to send)"
          disabled={loading}
        />
        <button
          className="btn btn-submit"
          onClick={sendMessage}
          disabled={loading || !input.trim()}
          style={{ height: "56px", minWidth: "52px" }}
        >
          {loading ? "..." : "Send"}
        </button>
      </div>
    </div>
  );
}
