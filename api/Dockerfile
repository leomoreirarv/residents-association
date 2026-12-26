FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /code

# Install packages first. Docker keeps this layer in cache until requirements.txt changes.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Do not run as root. Create the user first, so the files can belong to it.
RUN useradd --create-home --uid 1000 appuser

# The accounts and usage counts live here. compose and Fly mount a volume on it, so they survive a restart.
RUN mkdir /data && chown appuser:appuser /data
ENV DATABASE_PATH=/data/app.db

# --chown makes the files readable by appuser, whatever the file mode is on your Mac.
COPY --chown=appuser:appuser app ./app

# Starts as root only to fix the owner of /data, then runs the API as appuser.
COPY entrypoint.sh /usr/local/bin/entrypoint.sh
COPY ra.sh /usr/local/bin/ra
RUN chmod 755 /usr/local/bin/entrypoint.sh /usr/local/bin/ra

EXPOSE 8000

# Check that the API answers. Compose waits for this before it starts the SPA.
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=5 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/openapi.json', timeout=2)"

# app.serve listens on all addresses, IPv4 and IPv6 (not 127.0.0.1), or nothing can reach the API.
# ANTHROPIC_API_KEY comes from the environment at run time. It is never stored in the image.
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
CMD ["python", "-m", "app.serve"]
