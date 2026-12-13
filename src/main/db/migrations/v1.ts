export interface Migration {
  readonly version: number
  readonly name: string
  readonly sql: string
}

const V1_SQL = `
CREATE TABLE tournaments (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('INDIVIDUAL','TEAM')),
  pairing_system TEXT NOT NULL CHECK (pairing_system IN ('SWISS','ROUND_ROBIN')),
  pairing_ruleset TEXT NOT NULL,
  tiebreak_ruleset TEXT NOT NULL,
  round_robin_cycles INTEGER NOT NULL DEFAULT 1 CHECK (round_robin_cycles IN (1,2)),
  total_rounds INTEGER NOT NULL CHECK (total_rounds >= 1),
  boards_per_team INTEGER NOT NULL DEFAULT 4 CHECK (boards_per_team >= 1),
  enforce_board_order INTEGER NOT NULL DEFAULT 1 CHECK (enforce_board_order IN (0,1)),
  scoring_game TEXT NOT NULL CHECK (scoring_game IN ('1-0.5-0','3-1-0')),
  scoring_match TEXT NOT NULL CHECK (scoring_match IN ('2-1-0','3-1-0')),
  initial_ranking_rule TEXT NOT NULL,
  initial_seed TEXT,
  initial_color TEXT NOT NULL DEFAULT 'W' CHECK (initial_color IN ('W','B')),
  tie_breaks TEXT NOT NULL,
  bye_points_mode REAL NOT NULL DEFAULT 0 CHECK (bye_points_mode IN (0,0.5)),
  category_reference_year INTEGER,
  status TEXT NOT NULL CHECK (status IN ('SETUP','ACTIVE','COMPLETED')),
  revision INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE teams (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES tournaments(id),
  tpn INTEGER NOT NULL CHECK (tpn >= 1),
  name TEXT NOT NULL,
  club TEXT,
  average_elo REAL NOT NULL DEFAULT 0,
  average_elo_sum INTEGER NOT NULL DEFAULT 0,
  average_elo_count INTEGER NOT NULL DEFAULT 0,
  is_withdrawn INTEGER NOT NULL DEFAULT 0 CHECK (is_withdrawn IN (0,1)),
  paused_rounds TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  UNIQUE (tournament_id, tpn)
);

CREATE TABLE players (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES tournaments(id),
  team_id TEXT REFERENCES teams(id) ON DELETE RESTRICT,
  tpn INTEGER,
  roster_order INTEGER CHECK (roster_order >= 1),
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  gender TEXT NOT NULL DEFAULT 'M' CHECK (gender IN ('M','F')),
  birth_year INTEGER,
  title_category TEXT NOT NULL DEFAULT 'NC',
  elo_fide INTEGER NOT NULL DEFAULT 0 CHECK (elo_fide >= 0),
  elo_fsi INTEGER NOT NULL DEFAULT 0 CHECK (elo_fsi >= 0),
  federation TEXT NOT NULL DEFAULT 'ITA',
  fide_id TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  paused_rounds TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (tournament_id, tpn),
  UNIQUE (team_id, roster_order)
);

CREATE TABLE rounds (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES tournaments(id),
  round_number INTEGER NOT NULL CHECK (round_number >= 1),
  status TEXT NOT NULL CHECK (status IN ('DRAFT','PUBLISHED','COMPLETED')),
  engine_version TEXT,
  input_hash TEXT,
  pairing_seed TEXT,
  generated_at TEXT,
  published_at TEXT,
  completed_at TEXT,
  UNIQUE (tournament_id, round_number)
);

CREATE TABLE matches (
  id TEXT PRIMARY KEY,
  round_id TEXT NOT NULL REFERENCES rounds(id),
  table_number INTEGER NOT NULL CHECK (table_number >= 1),
  white_entity_id TEXT NOT NULL,
  black_entity_id TEXT,
  white_match_pts_x2 INTEGER NOT NULL DEFAULT 0,
  black_match_pts_x2 INTEGER NOT NULL DEFAULT 0,
  white_board_pts_x2 INTEGER NOT NULL DEFAULT 0,
  black_board_pts_x2 INTEGER NOT NULL DEFAULT 0,
  bye_type TEXT NOT NULL DEFAULT 'NONE'
    CHECK (bye_type IN ('NONE','PAIRING_BYE','REQUESTED_BYE','FORFEIT','SCHEDULED_BYE')),
  origin TEXT NOT NULL DEFAULT 'ENGINE'
    CHECK (origin IN ('ENGINE','MANUAL','BERGER','LATE_ENTRY','ABSENCE')),
  is_manual INTEGER NOT NULL DEFAULT 0 CHECK (is_manual IN (0,1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (round_id, table_number),
  CHECK (black_entity_id IS NULL OR white_entity_id <> black_entity_id)
);

CREATE TABLE games (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id),
  board_number INTEGER NOT NULL CHECK (board_number >= 1),
  white_player_id TEXT REFERENCES players(id) ON DELETE RESTRICT,
  black_player_id TEXT REFERENCES players(id) ON DELETE RESTRICT,
  result TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (result IN ('PENDING','1-0','0-1','1/2-1/2','1F-0F','0F-1F','0F-0F','BYE')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (match_id, board_number)
);

CREATE TABLE pairing_warnings (
  id TEXT PRIMARY KEY,
  round_id TEXT NOT NULL REFERENCES rounds(id),
  match_id TEXT REFERENCES matches(id),
  entity_id TEXT,
  code TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('INFO','WARNING','ERROR')),
  details_json TEXT NOT NULL,
  acknowledged INTEGER NOT NULL DEFAULT 0 CHECK (acknowledged IN (0,1)),
  created_at TEXT NOT NULL
);

CREATE TABLE audit_log (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES tournaments(id),
  revision INTEGER NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX teams_tournament_tpn ON teams(tournament_id, tpn);
CREATE INDEX teams_tournament_withdrawn ON teams(tournament_id, is_withdrawn);
CREATE INDEX players_tournament_tpn ON players(tournament_id, tpn);
CREATE INDEX players_team_roster ON players(team_id, roster_order);
CREATE INDEX players_tournament_active ON players(tournament_id, is_active);
CREATE INDEX matches_round ON matches(round_id);
CREATE INDEX matches_white_entity ON matches(white_entity_id);
CREATE INDEX matches_black_entity ON matches(black_entity_id);
CREATE INDEX games_match ON games(match_id);
CREATE INDEX games_white_player ON games(white_player_id);
CREATE INDEX games_black_player ON games(black_player_id);
CREATE INDEX pairing_warnings_round ON pairing_warnings(round_id);
CREATE INDEX audit_log_tournament_revision ON audit_log(tournament_id, revision);
`

export const MIGRATION_V1: Migration = {
  version: 1,
  name: 'initial-tournament-schema',
  sql: V1_SQL
}

export const MIGRATIONS: readonly Migration[] = [MIGRATION_V1]
