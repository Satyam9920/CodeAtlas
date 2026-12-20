from .auth import authenticate


def handle_login(username: str) -> str:
    user = authenticate(username)
    return user.display_name()
