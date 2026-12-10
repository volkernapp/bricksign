import { DatabaseSync } from "node:sqlite";

import {
  setAppEnv,
  type AppEnv,
  type D1Database,
  type D1Result,
  type D1Statement,
  type R2Bucket,
} from "../../lib/env";

/**
 * D1 es SQLite y el runtime de pruebas de Node trae SQLite: se emula el binding
 * con la implementación nativa, sin workerd ni red.
 *
 * `node:sqlite` existe desde Node 22.5, pero solo está disponible sin
 * `--experimental-sqlite` desde 22.13.0 (y 23.4.0 en la rama 23). Por eso
 * `package.json` declara `engines.node: "^22.13.0 || >=23.4.0"`: con una
 * versión anterior la suite no puede cargar este helper.
 */

type Param = string | number | null;

function toParam(value: unknown): Param {
  if (value === undefined) return null;
  if (typeof value === "boolean") return value ? 1 : 0;
  return value as Param;
}

class TestStatement implements D1Statement {
  constructor(
    private readonly db: DatabaseSync,
    private readonly sql: string,
    private readonly params: Param[] = [],
  ) {}

  bind(...values: unknown[]): D1Statement {
    return new TestStatement(this.db, this.sql, values.map(toParam));
  }

  async first<T = Record<string, unknown>>(column?: string): Promise<T | null> {
    const row = this.db.prepare(this.sql).get(...this.params) as
      | Record<string, unknown>
      | undefined;
    if (!row) return null;
    return (column === undefined ? row : row[column]) as T;
  }

  async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    return { results: this.db.prepare(this.sql).all(...this.params) as T[], success: true };
  }

  async run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    const info = this.db.prepare(this.sql).run(...this.params);
    return { results: [], success: true, meta: { changes: Number(info.changes) } };
  }
}

function createTestDb(): D1Database {
  const db = new DatabaseSync(":memory:");
  return {
    prepare: (sql: string) => new TestStatement(db, sql),
    batch: <T,>(statements: D1Statement[]) =>
      Promise.all(statements.map((statement) => statement.all<T>())),
    exec: async (sql: string) => {
      db.exec(sql);
      return { count: 0 };
    },
  };
}

export interface TestFiles extends R2Bucket {
  keys(): string[];
}

function createTestFiles(): TestFiles {
  const objects = new Map<string, Uint8Array>();
  return {
    async put(key, value) {
      objects.set(key, value instanceof Uint8Array ? value : new Uint8Array(value));
    },
    async get(key) {
      const bytes = objects.get(key);
      if (!bytes) return null;
      return { arrayBuffer: async () => bytes.slice().buffer as ArrayBuffer };
    },
    async delete(key) {
      objects.delete(key);
    },
    keys: () => [...objects.keys()],
  };
}

/** Bindings en memoria para todo el proceso de la prueba. */
export function useTestEnv(extra: Partial<AppEnv> = {}): { files: TestFiles } {
  const files = createTestFiles();
  setAppEnv({ DB: createTestDb(), FILES: files, ...extra });
  return { files };
}
