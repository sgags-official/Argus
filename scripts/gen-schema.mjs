// Regenerates api/_schema.js from db/schema.sql (single source of truth).
import { readFileSync, writeFileSync } from 'node:fs';
const sql = readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8');
writeFileSync(new URL('../api/_schema.js', import.meta.url), `// GENERATED from db/schema.sql by scripts/gen-schema.mjs. Do not edit.\nexport const SCHEMA_SQL = ${JSON.stringify(sql)};\n`);
console.log('api/_schema.js written');
