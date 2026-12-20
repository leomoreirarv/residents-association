FROM python:3.12-slim

# HOST is 0.0.0.0 in docker compose. On Fly it is "::", because Fly's private network uses IPv6.
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HOST=0.0.0.0

WORKDIR /code

# Install packages first. Docker keeps this layer in cache until requirements.txt changes.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Do not run as root. Create the user first, so the files can belong to it.
RUN useradd --create-home --uid 1000 appuser

# --chown makes the files readable by appuser, whatever the file mode is on your Mac.
COPY --chown=appuser:appuser app ./app

USER appuser

EXPOSE 8000

# Check that the API answers. Compose waits for this before it starts the SPA.
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=5 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/openapi.json', timeout=2)"

# Inside a container, listen on 0.0.0.0 (not 127.0.0.1), or nothing can reach the API.
# ANTHROPIC_API_KEY comes from the environment at run time. It is never stored in the image.
CMD ["sh", "-c", "exec uvicorn app.main:create --factory --host ${HOST} --port 8000"]
