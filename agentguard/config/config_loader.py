# config/config_loader.py

import json
import os

# finds config.json relative to this file's location
CONFIG_PATH = os.path.join(os.path.dirname(__file__), "config.json")

def load_config():
    """
    Reads and returns the full config dictionary.
    Called once at startup by middleware.
    """
    with open(CONFIG_PATH, "r") as f:
        config = json.load(f)
    return config


def get_hard_rules(config):
    """Returns just the hard rules section."""
    return config["hard_rules"]


def get_anomaly_settings(config):
    """Returns just the anomaly settings section."""
    return config["anomaly_settings"]


def get_constitution(config):
    """Returns the agent constitution string for Layer 3."""
    return config["agent_constitution"]


def get_agent_goal(config):
    """Returns the agent's declared goal."""
    return config["agent_goal"]