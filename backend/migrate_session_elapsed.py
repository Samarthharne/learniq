"""
Migration: add elapsed_seconds and last_resumed_at to assignment_sessions.

Safe to re-run — checks column existence before adding.
Run with:  python3 migrate_session_elapsed.py
"""
import sqlite3
import os

db_url = os.getenv('DATABASE_URL', '')
if db_url.startswith('sqlite:///'):
    db_path = db_url[len('sqlite:///'):]
else:
    db_path = os.path.join(os.path.dirname(__file__), 'instance', 'learniq.db')

print(f'Migrating: {db_path}')

conn = sqlite3.connect(db_path)
cur = conn.cursor()

# Inspect existing columns
cur.execute("PRAGMA table_info(assignment_sessions)")
existing = {row[1] for row in cur.fetchall()}
print(f'Existing columns: {existing}')

added = []

if 'elapsed_seconds' not in existing:
    cur.execute(
        "ALTER TABLE assignment_sessions ADD COLUMN elapsed_seconds INTEGER NOT NULL DEFAULT 0"
    )
    added.append('elapsed_seconds')

if 'last_resumed_at' not in existing:
    cur.execute(
        "ALTER TABLE assignment_sessions ADD COLUMN last_resumed_at DATETIME"
    )
    added.append('last_resumed_at')

conn.commit()
conn.close()

if added:
    print(f'Added columns: {added}')
else:
    print('No changes needed — columns already exist.')

print('Migration complete.')
