import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";

import { registerProductV1Routes } from "../../routes/product_v1.js";
import { registerFopProductReadV0Routes } from "../../routes/product_fop_v0.js";

export function registerProductModule(app: FastifyInstance, pool: Pool): void {
  registerProductV1Routes(app, pool);
  registerFopProductReadV0Routes(app); // no FDW provider by default: 503, never guess authority
}
