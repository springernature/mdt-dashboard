import os
import yaml


def load_config(path: str | None = None) -> dict:
    config_path = path or os.environ.get("CONFIG_PATH", "/app/config.yaml")
    with open(config_path, "r") as f:
        return yaml.safe_load(f)
