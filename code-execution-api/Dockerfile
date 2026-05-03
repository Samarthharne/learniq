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
    ca-certificates \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# Install Docker CLI binary (for docker exec/run via host Docker socket)
RUN curl -fsSL "https://download.docker.com/linux/static/stable/x86_64/docker-27.4.0.tgz" -o /tmp/docker.tgz \
    && tar -xzf /tmp/docker.tgz -C /tmp \
    && mv /tmp/docker/docker /usr/local/bin/docker \
    && chmod +x /usr/local/bin/docker \
    && rm -rf /tmp/docker /tmp/docker.tgz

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
# Must access /var/run/docker.sock to create executor containers.
# On Docker Desktop for Windows, matching socket group IDs is brittle, so run as root here.
USER root

# Gunicorn with gthread worker
# - 1 worker: executor pool queue is process-local, must be single-process
# - 64 threads: handles 64 concurrent requests (blocks while docker exec runs)
# - Scale by running multiple replicas, not multiple workers
CMD ["gunicorn", "--config", "gunicorn.conf.py", "app:app"]