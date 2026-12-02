import { create } from "zustand";
import type { ChatMessage, FileRecord, Repository } from "../types";

interface AppState {
  repo: Repository | null;
  selectedFileId: string | null;
  selectedFile: FileRecord | null;
  chatOpen: boolean;
  explorerOpen: boolean;
  hiddenCategories: string[];
  graphMode: "files" | "overview" | "symbols";
  conversations: Record<string, ChatMessage[]>;
  setRepo: (repo: Repository | null) => void;
  setSelectedFileId: (id: string | null) => void;
  setSelectedFile: (file: FileRecord | null) => void;
  setChatOpen: (open: boolean) => void;
  setExplorerOpen: (open: boolean) => void;
  toggleCategory: (category: string) => void;
  resetFilters: () => void;
  setGraphMode: (mode: "files" | "overview" | "symbols") => void;
  setConversation: (repoId: string, messages: ChatMessage[]) => void;
  clearConversation: (repoId: string) => void;
}

export const useAppStore = create<AppState>((set) => ({
  repo: null,
  selectedFileId: null,
  selectedFile: null,
  chatOpen: false,
  explorerOpen: false,
  hiddenCategories: [],
  graphMode: "files",
  conversations: {},
  setRepo: (repo) => set(state => ({ repo, graphMode: state.repo?.id === repo?.id && !((state.repo?.analyzed_files ?? 0) <= 500 && (repo?.analyzed_files ?? 0) > 500) ? state.graphMode : (repo?.analyzed_files ?? 0) > 500 ? "overview" : "files" })),
  setSelectedFileId: (selectedFileId) => set({ selectedFileId }),
  setSelectedFile: (selectedFile) => set({ selectedFile }),
  setChatOpen: (chatOpen) => set({ chatOpen }),
  setExplorerOpen: (explorerOpen) => set({ explorerOpen }),
  toggleCategory: (category) =>
    set((state) => ({
      hiddenCategories: state.hiddenCategories.includes(category)
        ? state.hiddenCategories.filter((item) => item !== category)
        : [...state.hiddenCategories, category],
    })),
  resetFilters: () => set({ hiddenCategories: [] }),
  setGraphMode: (graphMode) => set({ graphMode }),
  setConversation: (repoId, messages) =>
    set((state) => ({ conversations: { ...state.conversations, [repoId]: messages } })),
  clearConversation: (repoId) =>
    set((state) => {
      const conversations = { ...state.conversations };
      delete conversations[repoId];
      return { conversations };
    }),
}));
