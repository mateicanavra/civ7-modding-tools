import { mount } from "virtual:atlas-reader";
import { browserBooks } from "./books";

const root = document.getElementById("atlas");
if (!root) throw new Error("Missing Atlas reader root.");
const location = new URL(document.URL);
mount({ root, location, readMarkdown: browserBooks(location, fetch) });
