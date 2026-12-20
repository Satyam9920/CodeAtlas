from app.models import User
from app.audit import log_event


def is_session_active(username: str) -> bool:
    return bool(username)


def authenticate(username: str) -> User:
    user = User("u-1", username)
    log_event(f"login:{user.username}")
    return user
