import pytest
from pydantic import ValidationError

from app.config import Settings


@pytest.fixture(autouse=True)
def auth_settings(monkeypatch):
    monkeypatch.setenv("AUTH_SECRET", "s" * 32)
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "1-a.apps.googleusercontent.com")


def test_reads_values_from_environment(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-test")
    monkeypatch.setenv("ANTHROPIC_MODEL", "my-model")

    settings = Settings(_env_file=None)

    assert settings.anthropic_api_key.get_secret_value() == "sk-test"
    assert settings.anthropic_model == "my-model"


def test_model_has_a_default(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-test")
    monkeypatch.delenv("ANTHROPIC_MODEL", raising=False)

    assert Settings(_env_file=None).anthropic_model


def test_missing_api_key_fails_fast(monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)

    with pytest.raises(ValidationError):
        Settings(_env_file=None)


def test_api_key_is_hidden_in_repr(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-super-secret")

    assert "sk-super-secret" not in repr(Settings(_env_file=None))


def test_log_level_defaults_to_info(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-test")
    monkeypatch.delenv("LOG_LEVEL", raising=False)

    assert Settings(_env_file=None).log_level == "INFO"


def test_log_level_can_be_set_from_environment(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-test")
    monkeypatch.setenv("LOG_LEVEL", "DEBUG")

    assert Settings(_env_file=None).log_level == "DEBUG"


@pytest.mark.parametrize("missing", ["AUTH_SECRET", "GOOGLE_CLIENT_ID"])
def test_missing_login_settings_fail_fast(monkeypatch, missing):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-test")
    monkeypatch.delenv(missing)

    with pytest.raises(ValidationError):
        Settings(_env_file=None)


def test_short_secret_fails_fast(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-test")
    monkeypatch.setenv("AUTH_SECRET", "short")

    with pytest.raises(ValidationError):
        Settings(_env_file=None)


def test_a_client_secret_in_place_of_the_client_id_fails_fast(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-test")
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "GOCSPX-something")

    with pytest.raises(ValidationError):
        Settings(_env_file=None)
