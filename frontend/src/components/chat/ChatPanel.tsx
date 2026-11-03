import { useEffect, useMemo, useRef, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Send, Trash2, X } from "lucide-react";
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

export function ChatDrawer({ repoId }: { repoId: string }) {
  const setChatOpen = useAppStore((s) => s.setChatOpen);
  const selectedFileId = useAppStore((s) => s.selectedFileId);
  const setSelectedFileId = useAppStore((s) => s.setSelectedFileId);
  const setExplorerOpen = useAppStore((s) => s.setExplorerOpen);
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
    <aside className="fixed inset-y-0 right-0 z-50 flex h-full w-full max-w-[420px] flex-col border-l border-[#292A35] bg-[#101116] md:static md:z-auto md:h-full md:w-[420px] md:shrink-0">
      <header data-guide-target="chat-panel" className="flex items-center justify-between border-b border-[#292A35] px-3 py-3">
        <div>
          <div className="text-[13px] font-medium">Unfold AI</div>
          <div className="text-[11px] text-[#666978]">Repository-aware Gemma assistant</div>
        </div>
        <div className="flex gap-2">
          <button aria-label="Clear conversation" onClick={() => clearConversation(repoId)} className="text-[#666978] hover:text-white">
            <Trash2 size={15} />
          </button>
          <button aria-label="Close chat" onClick={() => setChatOpen(false)} className="text-[#666978] hover:text-white">
            <X size={16} />
          </button>
        </div>
      </header>
      <div data-guide-target="chat-messages" className="flex-1 space-y-3 overflow-auto p-3">
        {rendered.length === 0 ? (
          <div className="space-y-2">
            <p data-guide-target="chat-context" className="text-[12px] text-[#9294A3]">
              Answers are grounded in this repository. Relevant snippets are sent to Google hosted Gemma.
            </p>
            {SUGGESTIONS.map((item) => (
              <button
                key={item}
                onClick={() => send(item)}
                className="block w-full rounded-md border border-[#292A35] bg-[#14151B] px-2 py-1.5 text-left text-[12px] text-[#E8E9F0] hover:border-[#A78BFA55]"
              >
                {item}
              </button>
            ))}
          </div>
        ) : (
          rendered.map((message, index) => (
            <div
              key={`${message.role}-${index}`}
              className={`rounded-lg px-3 py-2 text-[13px] ${
                message.role === "user" ? "bg-[#191A22] text-[#E8E9F0]" : "bg-[#14151B] text-[#C9CBD6]"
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
                            className="font-mono text-[#67E8F9]"
                            onClick={() => {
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
      {error ? <p className="px-3 text-[12px] text-[#FB7185]">{error}</p> : null}
      <form
        className="flex gap-2 border-t border-[#292A35] p-3"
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
          className="flex-1 rounded-md border border-[#292A35] bg-[#14151B] px-3 py-2 text-[13px] outline-none"
        />
        <button type="submit" className="rounded-md bg-[#A78BFA] px-3 text-[#090A0D]" disabled={busy}>
          <Send size={15} />
        </button>
      </form>
    </aside>
  );
}
