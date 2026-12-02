export type AnalysisStage =
  | "uploaded"
  | "fetching"
  | "extracting"
  | "scanning"
  | "detecting_imports"
  | "identifying_entry_points"
  | "building_graph"
  | "generating_summaries"
  | "ready"
  | "failed";

export interface Repository {
  saved?: boolean;
  id: string;
  name: string;
  owner: string;
  created_at: string;
  status: string;
  stage: AnalysisStage | string;
  stage_label?: string;
  graph_version?: string | null;
  error?: string | null;
  language?: string | null;
  file_count: number;
  analyzed_files: number;
  warning?: string | null;
}

export interface FileNodeData {
  name: string;
  path: string;
  category: string;
  color: string;
  linesOfCode: number;
  dependencyCount: number;
  dependents?: number;
  rank: number;
  status: string;
  extension?: string;
  externalCount?: number;
  fileIds?: string[];
  isModule?: boolean;
  [key: string]: unknown;
}

export interface GraphPayload {
  nodes: Array<{
    id: string;
    type?: string;
    position: { x: number; y: number };
    data: FileNodeData;
  }>;
  edges: Array<{
    id: string;
    source: string;
    target: string;
    type?: string;
    label?: string;
    data?: { relationship: string; spec?: string };
  }>;
  stats: {
    nodeCount: number;
    edgeCount: number;
    density: number;
    internalDependencies: number;
    externalDependencies: number;
    visibleEdges: number;
  };
}

export interface FileRecord {
  id: string;
  name: string;
  path: string;
  extension: string;
  category: string;
  lines_of_code: number;
  size_bytes: number;
  import_count: number;
  export_count: number;
  exports: string[];
  symbols: { classes: Array<{ name: string }>; functions: string[] };
  internal_dependencies: string[];
  external_dependencies: string[];
  unresolved_dependencies: string[];
  dependents: string[];
  in_degree: number;
  out_degree: number;
  rank: number;
  centrality: number;
  is_entry: boolean;
  parse_error?: string | null;
  analyzed: boolean;
  content?: string;
  summary?: string;
}

export interface TreeNode {
  name: string;
  path: string;
  type: "file" | "directory";
  id?: string;
  extension?: string;
  children?: TreeNode[];
}

export interface AnalysisOverview {
  entry_points: Array<{ file_id: string; path: string; confidence: string; reason: string }>;
  categories: Record<string, number>;
  languages: Record<string, number>;
  frameworks: string[];
  libraries: string[];
  syllabus: SyllabusSection[];
  stats: GraphPayload["stats"];
  file_count: number;
  repo_summary?: string | null;
}

export interface SyllabusSection {
  id: string;
  title: string;
  explanation: string;
  files: Array<{ id: string; name: string; path: string; category: string }>;
  completed?: boolean;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}
