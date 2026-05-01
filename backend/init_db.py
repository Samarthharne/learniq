# init_db.py — Initialize (optionally reset) the database schema
from app import create_app
from models import db

def init_database(drop_first=True):
    app = create_app()
    with app.app_context():
        if drop_first:
            print("Dropping existing tables...")
            db.drop_all()
        print("Creating tables...")
        db.create_all()
        print("Tables:", ", ".join(t.name for t in db.metadata.sorted_tables))
        print("✅ Database initialized successfully!")

if __name__ == "__main__":
    init_database()
