from pydantic import PositiveInt, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_DATABASE_PATH = "app.db"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    anthropic_api_key: SecretStr
    anthropic_model: str = "claude-sonnet-5-5"
    log_level: str = "INFO"
    # Model tokens (input + output) that all users together can spend in one day.
    daily_token_limit: PositiveInt = 130_000
    database_path: str = DEFAULT_DATABASE_PATH
