import "./reader.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Atlas } from "./Atlas";
import { loadDocument } from "./reader";

const page = loadDocument(new URL(document.URL), fetch);
createRoot(document.getElementById("atlas")!).render(
  <StrictMode>
    <Atlas page={page} />
  </StrictMode>
);
