import { readFileSync } from "node:fs";
import { buildSchema, parse, validate } from "graphql";
import * as Q from "./queries";
const schema = buildSchema(readFileSync("anilist/schema.graphql", "utf8"));
for (const [n, q] of Object.entries(Q)) { const e = validate(schema, parse(q)); console.log(n, e.length ? e.map(x => x.message) : "valid"); }
console.log("control (must fail):", validate(schema, parse("{ Media(id: 1) { nope episodes(x: 1) } }")).length, "errors");
