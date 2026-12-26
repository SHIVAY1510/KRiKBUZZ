from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # Environment
    app_env: str = "development"

    # Auth & Security (required in production — never hardcode production secrets)
    secret_key: str = ""
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 1440
    encryption_key: str = ""
    webhook_secret: str = ""

    # Admin bootstrap (loaded from env, never hardcoded in source)
    admin_email: str = ""
    admin_password: str = ""

    # External AI & Cricket APIs (backend-only)
    groq_api_key: str = ""
    gemini_api_key: str = ""
    openrouter_api_key: str = ""
    cricapi_key: str = ""
    sportscore_api_key: str = ""

    # Infrastructure & Services
    database_url: str = "sqlite:///./krikbuzz.db"
    redis_url: str = ""
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""

    # App runtime (always-live demo match required by evaluation contract)
    enable_demo_simulator: bool = True
    frontend_url: str = "http://localhost:5173"
    simulator_interval_seconds: float = 2.5

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    def validate_startup(self) -> None:
        """Fail safely if critical secrets are missing or weak. Never logs secret values."""
        is_prod = self.app_env.lower() == "production"
        if not self.secret_key or self.secret_key.startswith("replace_with_"):
            raise RuntimeError(
                "Missing required SECRET_KEY environment variable. Set it in backend/.env or your platform secret manager."
            )
        if is_prod and len(self.secret_key) < 32:
            raise RuntimeError("SECRET_KEY must be at least 32 characters in production.")
        if is_prod and (not self.database_url or self.database_url.startswith("your_")):
            raise RuntimeError("Missing required DATABASE_URL environment variable for production.")


settings = Settings()
settings.validate_startup()
