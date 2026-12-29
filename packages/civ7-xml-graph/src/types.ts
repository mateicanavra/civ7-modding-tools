/** The file is an opaque identifier retained in the graph and manifest. */
export interface XmlSource {
  readonly file: string;
  readonly text: string;
}

/** Supply layers in precedence order, oldest first. */
export type XmlSources = Iterable<XmlSource> | AsyncIterable<XmlSource>;

export type DescribeSource = (file: string) => { label: string; url?: string };

export type Row = Record<string, any> & { __table?: string; __file?: string };

export interface RowRecord {
  table: string;
  key?: string;
  row: Row;
  file: string;
  seq: number;
  deleted?: boolean;
}

export interface TableIndex {
  table: string;
  rows: RowRecord[];
  byCol: Map<string, Map<string, RowRecord[]>>;
}

export interface Index {
  tables: Map<string, TableIndex>;
}

export interface NodeKey {
  table: string;
  id: string;
}

export interface GraphNode {
  key: NodeKey;
  row: Row;
  file: string;
}
export interface GraphEdge {
  from: NodeKey;
  to: NodeKey;
  label?: string;
}

export interface Graph {
  nodes: Map<string, GraphNode>;
  edges: GraphEdge[];
}

export interface CrawlResult {
  graph: Graph;
  manifestFiles: string[];
}
