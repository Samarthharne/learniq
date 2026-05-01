FROM python:3.11-slim

# Metadata
LABEL maintainer="Backend Team"
LABEL description="Code Judge Engine - Multi-language code execution service"
LABEL version="1.0.0"

# ============================================================================
# INSTALL ONLY DOCKER CLI (compilers are in executor image, not needed here)
# ============================================================================

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    docker.io \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# ============================================================================
# SETUP APPLICATION
# ============================================================================

# Set working directory
WORKDIR /app

# Copy Python dependencies
COPY requirements.txt .

# Install Python packages
RUN pip3 install --no-cache-dir -r requirements.txt

# Copy application code
COPY app/app.py .

# Create execution directory with proper permissions
RUN mkdir -p /tmp/judge && chmod 777 /tmp/judge

# ============================================================================
# CONFIGURE SERVICE
# ============================================================================

# Expose Flask port
EXPOSE 5000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:5000/health || exit 1

# Copy gunicorn config
COPY gunicorn.conf.py .

# Create non-root user for security (needs docker group for socket access)
RUN groupadd -r appuser && useradd -r -g appuser -d /app appuser \
    && chown -R appuser:appuser /app
USER appuser

# Gunicorn with gthread worker
# - 1 worker: executor pool queue is process-local, must be single-process
# - 64 threads: handles 64 concurrent requests (blocks while docker exec runs)
# - Scale by running multiple replicas, not multiple workers
CMD ["gunicorn", "--config", "gunicorn.conf.py", "app:app"]