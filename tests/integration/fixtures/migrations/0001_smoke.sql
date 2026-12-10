CREATE TABLE smoke_fixture (
  id INTEGER PRIMARY KEY,
  label TEXT NOT NULL
);

INSERT INTO smoke_fixture (id, label) VALUES (1, 'migration applied');
