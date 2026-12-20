from app.auth import is_session_active


def log_event(event: str) -> str:
    active = is_session_active("system")
    return f"{event}:active={active}"
