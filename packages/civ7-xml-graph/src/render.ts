export async function renderSvg(
  dot: string,
  engine: "dot" | "neato" | "fdp" | "sfdp" | "circo" | "twopi" = "dot"
) {
  const { Graphviz } = await import("@hpcc-js/wasm-graphviz");
  const gv = await Graphviz.load();
  return gv.layout(dot, "svg", engine);
}
