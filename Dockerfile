FROM node:20-slim AS frontend-builder

WORKDIR /frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend ./
RUN npm run build

FROM python:3.11.11-slim-bookworm AS backend

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8000

WORKDIR /app

# Install Python dependencies first for better Docker layer caching
COPY api/requirements.txt ./api/requirements.txt
RUN pip install --no-cache-dir --default-timeout=120 --retries 5 --upgrade pip && \
    pip install --no-cache-dir --default-timeout=120 --retries 5 -r api/requirements.txt

# Copy backend application code, migrations, and optional Windows agent package
COPY alembic.ini ./
COPY api ./api
COPY agent.zip* ./
COPY docker/entrypoint.sh ./docker/entrypoint.sh

# Normalize line endings (in case built from Windows) and run as non-root user
RUN sed -i 's/\r$//' /app/docker/entrypoint.sh && \
    chmod +x /app/docker/entrypoint.sh && \
    addgroup --system app && \
    adduser --system --ingroup app appuser && \
    mkdir -p /app/storage && \
    chown -R appuser:app /app

USER appuser

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD python -c "import os, urllib.request; urllib.request.urlopen(f'http://127.0.0.1:{os.environ.get(\"PORT\", \"8000\")}/health')"

ENTRYPOINT ["/app/docker/entrypoint.sh"]

# Optional full-stack stage for local docker-compose or single-service hosts
FROM backend AS fullstack
COPY --from=frontend-builder --chown=appuser:app /frontend/dist ./frontend/dist
