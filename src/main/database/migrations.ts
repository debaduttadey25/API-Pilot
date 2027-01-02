const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')"
const TIMESTAMPS = `
  created_at TEXT NOT NULL DEFAULT (${NOW}),
  updated_at TEXT NOT NULL DEFAULT (${NOW})`

/**
 * Applied in order; `PRAGMA user_version` records how many have run.
 * Never edit a released entry: append a new one.
 */
export const MIGRATIONS: readonly string[] = [
  `
  CREATE TABLE workspaces (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,${TIMESTAMPS}
  );
  CREATE TABLE collections (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    name TEXT NOT NULL,${TIMESTAMPS}
  );
  CREATE TABLE folders (
    id TEXT PRIMARY KEY,
    collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    parent_id TEXT REFERENCES folders(id) ON DELETE CASCADE,
    name TEXT NOT NULL,${TIMESTAMPS}
  );
  CREATE TABLE requests (
    id TEXT PRIMARY KEY,
    collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    folder_id TEXT REFERENCES folders(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    method TEXT NOT NULL,
    url TEXT NOT NULL,
    data TEXT NOT NULL,${TIMESTAMPS}
  );
  CREATE TABLE environments (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    name TEXT NOT NULL,${TIMESTAMPS},
    UNIQUE (workspace_id, name)
  );
  CREATE TABLE environment_variables (
    id TEXT PRIMARY KEY,
    environment_id TEXT NOT NULL REFERENCES environments(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    value TEXT NOT NULL,
    is_secret INTEGER NOT NULL DEFAULT 0 CHECK (is_secret IN (0, 1)),
    enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),${TIMESTAMPS}
  );
  CREATE TABLE request_history (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    request_id TEXT REFERENCES requests(id) ON DELETE SET NULL,
    method TEXT NOT NULL,
    url TEXT NOT NULL,
    status INTEGER,
    duration_ms INTEGER,
    data TEXT NOT NULL,
    executed_at TEXT NOT NULL DEFAULT (${NOW})
  );

  CREATE INDEX idx_collections_workspace ON collections(workspace_id);
  CREATE INDEX idx_folders_collection ON folders(collection_id);
  CREATE INDEX idx_folders_parent ON folders(parent_id);
  CREATE INDEX idx_requests_collection ON requests(collection_id);
  CREATE INDEX idx_requests_folder ON requests(folder_id);
  CREATE INDEX idx_variables_environment ON environment_variables(environment_id);
  CREATE INDEX idx_history_recent ON request_history(workspace_id, executed_at DESC);
  CREATE INDEX idx_history_method ON request_history(workspace_id, method);
  CREATE INDEX idx_history_request ON request_history(request_id);
  `,
  // Workspace-wide variables live in one hidden environment per workspace.
  `
  ALTER TABLE environments ADD COLUMN is_global INTEGER NOT NULL DEFAULT 0 CHECK (is_global IN (0, 1));
  CREATE UNIQUE INDEX idx_environments_global ON environments(workspace_id) WHERE is_global = 1;
  `,
  // Values written by scripts are not expanded again.
  `
  ALTER TABLE environment_variables ADD COLUMN is_literal INTEGER NOT NULL DEFAULT 0 CHECK (is_literal IN (0, 1));
  `,
  // Open tabs, restored at the next start.
  `
  CREATE TABLE open_tabs (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    position INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 0 CHECK (active IN (0, 1)),
    data TEXT NOT NULL,
    result_id TEXT,
    response TEXT
  );
  CREATE INDEX idx_tabs_workspace ON open_tabs(workspace_id);
  `
]
