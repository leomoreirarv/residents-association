from pydantic import Field, PositiveInt, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_DATABASE_PATH = "app.db"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore", env_nested_delimiter="__")

    anthropic_api_key: SecretStr
    # Public. From https://console.cloud.google.com/auth/clients
    google_client_id: str = Field(pattern=r"\.apps\.googleusercontent\.com$")
    # Signs the login tokens. Changing it logs everybody out.
    auth_secret: SecretStr = Field(min_length=32)
    # False only for http://localhost, because Safari drops Secure cookies there.
    cookie_secure: bool = True
    anthropic_model: str = "claude-sonnet-5-5"
    log_level: str = "INFO"
    # Model tokens (input + output) that all users together can spend in one day.
    daily_token_limit: PositiveInt = 130_000
    # The same for one person. About 30 normal tickets.
    daily_token_limit_per_user: PositiveInt = 40_000
    # Tickets that one person can send in one day. They cost disk space, also when the
    # tokens are used up and nothing is sorted.
    daily_ticket_limit_per_user: PositiveInt = 20
    # One SQLite file for the accounts, the usage counts and the tickets.
    database_path: str = DEFAULT_DATABASE_PATH
