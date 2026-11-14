/** Génère schema/plan.schema.v<MAJ.MIN>.json depuis les schémas Zod. */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildJsonSchema, jsonSchemaFileName } from "../src/json-schema";

const out = fileURLToPath(new URL(`../schema/${jsonSchemaFileName()}`, import.meta.url));
writeFileSync(out, JSON.stringify(buildJsonSchema(), null, 2) + "\n");
console.log(`JSON Schema écrit : ${out}`);
