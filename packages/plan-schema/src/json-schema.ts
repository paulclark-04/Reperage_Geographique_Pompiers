import { z } from "zod";
import { BuildingSchema, SCHEMA_VERSION } from "./schema";

/** JSON Schema (draft 2020-12) du format Building, généré depuis Zod. */
export function buildJsonSchema(): Record<string, unknown> {
  const schema = z.toJSONSchema(BuildingSchema, {
    io: "input",
    target: "draft-2020-12",
  }) as Record<string, unknown>;
  return {
    ...schema,
    $id: `https://github.com/vianneydemaximy/Reperage_Geographique_Pompiers/schema/plan.schema.v${SCHEMA_VERSION}.json`,
    title: `Plan de bâtiment pour le repérage des sapeurs-pompiers (v${SCHEMA_VERSION})`,
  };
}

export function jsonSchemaFileName(): string {
  const [maj, min] = SCHEMA_VERSION.split(".");
  return `plan.schema.v${maj}.${min}.json`;
}
