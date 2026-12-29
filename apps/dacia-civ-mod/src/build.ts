import { dacia } from "./civilizations/dacia.js";
import { assembleDacia } from "./mod.js";

assembleDacia(dacia).build("./dist/mod");
