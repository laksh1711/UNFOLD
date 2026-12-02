import dagre from "dagre";
import type { Edge, Node } from "@xyflow/react";

const NODE_WIDTH = 220;
const NODE_HEIGHT = 82;

export function layoutGraph(nodes: Node[], edges: Edge[], rankdir: "TB" | "LR" = "LR") {
  // Keep large repositories compact and group neighboring source paths together.
  // Place isolated files last so hiding them leaves a contiguous graph.
  if (nodes.length > 500 || edges.length === 0) {
    const connected = new Set(edges.flatMap(edge => [edge.source, edge.target]));
    const ordered = [...nodes].sort((a, b) =>
      Number(connected.has(b.id)) - Number(connected.has(a.id)) ||
      String(a.data.path ?? a.id).localeCompare(String(b.data.path ?? b.id))
    );
    const columns = Math.ceil(Math.sqrt(connected.size || nodes.length));
    return ordered.map((node, index) => ({
      ...node,
      initialWidth: NODE_WIDTH,
      initialHeight: NODE_HEIGHT,
      position: {
        x: (index % columns) * (NODE_WIDTH + 72),
        y: Math.floor(index / columns) * (NODE_HEIGHT + 36),
      },
    }));
  }

  const graph = new dagre.graphlib.Graph();
  graph.setDefaultEdgeLabel(() => ({}));
  graph.setGraph({
    rankdir,
    ranker: "network-simplex",
    nodesep: 36,
    ranksep: 160,
    edgesep: 25,
    marginx: 48,
    marginy: 48,
  });

  const sortedNodes = [...nodes].sort((a, b) => a.id.localeCompare(b.id));
  const sortedEdges = [...edges].sort((a, b) =>
    `${a.source}->${a.target}`.localeCompare(`${b.source}->${b.target}`)
  );

  sortedNodes.forEach((node) => {
    graph.setNode(node.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  });
  sortedEdges.forEach((edge) => {
    graph.setEdge(edge.source, edge.target);
  });
  dagre.layout(graph);

  return sortedNodes.map((node) => {
    const position = graph.node(node.id);
    return {
      ...node,
      position: {
        x: position.x - NODE_WIDTH / 2,
        y: position.y - NODE_HEIGHT / 2,
      },
    };
  });
}
