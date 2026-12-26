FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/*

# Release version reported by /api/health (dashboard footer chip).
# CI passes the tag-derived version; runtime env overrides win.
ARG APP_VERSION=1.0.0
ENV APP_VERSION=${APP_VERSION}

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# --proxy-headers + forwarded-allow-ips "*" make request.client.host reflect the
# real client behind the compose nginx proxy (which sets X-Forwarded-For). The
# backend is only reachable from nginx on the internal network, so trusting any
# peer is safe here; without this the per-IP auth rate limiter sees one shared
# nginx IP and effectively locks out everyone globally (FINDINGS H2).
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*"]
