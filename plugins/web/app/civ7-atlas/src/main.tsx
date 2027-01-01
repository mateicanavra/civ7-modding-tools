import "./reader.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Atlas } from "./Atlas";
import type { MountReader } from "./index";
import { loadDocument } from "./reader";

/** Mount the selected static reader once for this page. */
export const mount: MountReader = ({ root, location, readMarkdown }) => {
  const page = loadDocument(location, readMarkdown);
  createRoot(root).render(
    <StrictMode>
      <Atlas page={page} />
    </StrictMode>
  );
};
