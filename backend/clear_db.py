# clear_db.py — Drop all tables and recreate schema
from app import create_app
from models import db

def clear_database():
    app = create_app()
    with app.app_context():
        db.drop_all()
        db.create_all()
        print("✅ Database cleared successfully!")

if __name__ == "__main__":
    clear_database()
