# config.py
import os
from datetime import timedelta
from dotenv import load_dotenv

load_dotenv()

class Config:
    SECRET_KEY = os.getenv('SECRET_KEY', 'dev-secret-key')
    SQLALCHEMY_DATABASE_URI = os.getenv('DATABASE_URL')
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    
    # JWT Config
    JWT_SECRET_KEY = os.getenv('JWT_SECRET_KEY', 'jwt-secret-key')
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(seconds=int(os.getenv('JWT_ACCESS_TOKEN_EXPIRES', 604800)))
    
    # OJ Service (code-execution-api listens on 5000; 127.0.0.1 avoids Windows IPv6 localhost quirks)
    OJ_SERVICE_URL = os.getenv('OJ_SERVICE_URL', 'http://127.0.0.1:5000')
    
    # CORS (127.0.0.1 vs localhost are different origins in browsers)
    CORS_ORIGINS = os.getenv(
        'CORS_ORIGINS',
        'http://localhost:5173,http://127.0.0.1:5173',
    ).split(',')

    # Password policy
    PASSWORD_MIN_LENGTH = 8
    PASSWORD_REQUIRE_UPPER = True
    PASSWORD_REQUIRE_LOWER = True
    PASSWORD_REQUIRE_DIGIT = True

    # Max code submission size (bytes)
    MAX_CODE_SIZE = 100 * 1024  # 100 KB

    # Flask request body limit (10 MB)
    MAX_CONTENT_LENGTH = 10 * 1024 * 1024
    
class DevelopmentConfig(Config):
    DEBUG = True

class ProductionConfig(Config):
    DEBUG = False

    # Tighter JWT expiry in production (24 hours, configurable)
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(seconds=int(os.getenv('JWT_ACCESS_TOKEN_EXPIRES', 86400)))

    # SQLAlchemy connection pool — sized for ~1 000 concurrent users
    # 20 connections × 3 workers × 3 replicas = 180 connections (< PG max 500)
    SQLALCHEMY_ENGINE_OPTIONS = {
        'pool_size': 20,
        'max_overflow': 40,
        'pool_recycle': 300,    # recycle connections every 5 min
        'pool_pre_ping': True,  # verify connections before use
        'pool_timeout': 10,
    }

class TestingConfig(Config):
    """Testing configuration"""
    TESTING = True
    DEBUG = True
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    JWT_SECRET_KEY = 'test-secret-key'
    JWT_ACCESS_TOKEN_EXPIRES = False
    WTF_CSRF_ENABLED = False
    OJ_SERVICE_URL = 'http://127.0.0.1:5000'

config = {
    'development': DevelopmentConfig,
    'production': ProductionConfig,
    'testing': TestingConfig,
    'default': DevelopmentConfig
}