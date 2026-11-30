import { useEffect, useMemo, useRef, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Send, Trash2 } from "lucide-react";
import { useAppStore } from "../../store/useAppStore";
import { api, apiUrl } from "../../services/api";
import type { ChatMessage } from "../../types";

const SUGGESTIONS = [
  "Explain this project.",
  "How does authentication work?",
  "Find the application entry point.",
  "Explain the database architecture.",
  "What are the most important modules?",
  "What happens when a user logs in?",
  "Which files depend on the authentication service?",
];
const EMPTY_MESSAGES: ChatMessage[] = [];

export function ChatPanel({ repoId }: { repoId: string }) {
  const selectedFileId = useAppStore((s) => s.selectedFileId);
  const setSelectedFileId = useAppStore((s) => s.setSelectedFileId);
  const setExplorerOpen = useAppStore((s) => s.setExplorerOpen);
  const setChatOpen = useAppStore((s) => s.setChatOpen);
  const messages = useAppStore((s) => s.conversations[repoId] || EMPTY_MESSAGES);
  const setConversation = useAppStore((s) => s.setConversation);
  const clearConversation = useAppStore((s) => s.clearConversation);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [filePaths, setFilePaths] = useState<Map<string, string>>(new Map());
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api.files(repoId)
      .then(({ files }) => setFilePaths(new Map(files.map((file) => [file.path, file.id]))))
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load repository files."));
  }, [repoId]);

  async function send(text: string) {
    if (!text.trim() || busy) return;
    const history = messages;
    const next = [...messages, { role: "user" as const, content: text }];
    setConversation(repoId, next);
    setInput("");
    setBusy(true);
    setError("");
    let assistant = "";
    setConversation(repoId, [...next, { role: "assistant", content: "" }]);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 75_000);
    let completed = false;
    try {
      const response = await fetch(apiUrl(`/api/repositories/${repoId}/chat`), {
        credentials: "include",
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, selected_file_id: selectedFileId, history }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null) as { detail?: string } | null;
        throw new Error(body?.detail || `Chat request failed (${response.status}).`);
      }
      if (!response.body) throw new Error("No response stream");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      const handleEvent = (frame: string) => {
        const data = frame
          .split(/\r?\n/)
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trimStart())
          .join("\n");
        if (!data) return;
        const payload = JSON.parse(data) as { text?: string; error?: string; done?: boolean };
        if (payload.error) throw new Error(payload.error);
        if (payload.done) completed = true;
        if (payload.text) {
          assistant += payload.text;
          setConversation(repoId, [...next, { role: "assistant", content: assistant }]);
        }
      };
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          buffer += decoder.decode();
          if (buffer.trim()) handleEvent(buffer);
          break;
        }
        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split(/\r?\n\r?\n/);
        buffer = chunks.pop() || "";
        for (const chunk of chunks) handleEvent(chunk);
      }
      if (!completed) throw new Error("Gemma ended the response before completing it. Please try again.");
      if (!assistant) throw new Error("Gemma returned an empty response.");
    } catch (err) {
      setError(
        controller.signal.aborted
          ? "Gemma took too long to respond. Please try again."
          : err instanceof Error
            ? err.message
            : "Chat failed",
      );
      setConversation(repoId, next);
    } finally {
      window.clearTimeout(timeoutId);
      setBusy(false);
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }

  const rendered = useMemo(() => messages, [messages]);

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-surface">
      <header data-guide-target="chat-panel" className="flex shrink-0 items-center justify-between border-b border-border px-3 py-3">
        <div>
          <div className="text-[13px] font-semibold text-text">Unfold AI</div>
          <div className="text-[12px] text-muted">Repository-aware Gemma assistant</div>
        </div>
        <button type="button" aria-label="Clear conversation" title="Clear conversation" onClick={() => clearConversation(repoId)} className="rounded-control p-1.5 text-muted hover:bg-surface-muted hover:text-text">
          <Trash2 size={15} />
        </button>
      </header>
      <div data-guide-target="chat-messages" className="min-h-0 flex-1 space-y-3 overflow-auto p-3">
        {rendered.length === 0 ? (
          <div className="space-y-2">
            <p data-guide-target="chat-context" className="text-[13px] leading-5 text-muted">
              Answers are grounded in this repository. Relevant snippets are sent to Google hosted Gemma.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {SUGGESTIONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => send(item)}
                  className="rounded-pill border border-border bg-surface px-2.5 py-1.5 text-left text-[12px] text-text-muted transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-accent"
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
        ) : (
          rendered.map((message, index) => (
            <div
              key={`${message.role}-${index}`}
              className={`rounded-card px-3 py-2 text-[13px] ${
                message.role === "user" ? "ml-8 bg-accent-soft text-text" : "mr-5 bg-surface-muted text-text-muted"
              }`}
            >
              <div className="markdown-body">
                <Markdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    code({ children }) {
                      const text = String(children);
                      const fileId = filePaths.get(text);
                      if (fileId) {
                        return (
                          <button
                            className="font-mono text-accent hover:underline"
                            onClick={() => {
                              setChatOpen(false);
                              setSelectedFileId(fileId);
                              setExplorerOpen(true);
                            }}
                          >
                            {text}
                          </button>
                        );
                      }
                      return <code>{children}</code>;
                    },
                  }}
                >
                  {message.content || (busy ? "Gemma is preparing a repository-aware answer…" : "")}
                </Markdown>
              </div>
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>
      {error ? <p role="alert" className="px-3 text-[12px] text-danger">{error}</p> : null}
      <form
        className="flex shrink-0 gap-2 border-t border-border p-3"
        onSubmit={(event) => {
          event.preventDefault();
          send(input);
        }}
      >
        <input
          data-guide-target="chat-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about this repository"
          className="min-w-0 flex-1 rounded-control border border-border bg-surface px-3 py-2 text-[13px] text-text outline-none placeholder:text-subtle focus:border-accent"
        />
        <button type="submit" aria-label="Send message" className="rounded-control bg-accent px-3 text-white hover:bg-accent-hover disabled:opacity-50" disabled={busy}>
          <Send size={15} />
        </button>
      </form>
    </div>
  );
}
