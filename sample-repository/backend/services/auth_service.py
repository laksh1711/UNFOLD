from db.connection import db
from models.user import User
from utils.hash import verify_password
from utils.jwt import decode_token, encode_token


class AuthService:
    def login(self, email: str, password: str) -> dict:
        user = self._find_by_email(email)
        if not user or not verify_password(password, user.password_hash):
            raise ValueError("Invalid credentials")
        return {"token": encode_token(user.id), "user": user}

    def current_user(self, token: str) -> User:
        payload = decode_token(token)
        user = db.users.get(payload["sub"])
        if not user:
            raise ValueError("Unknown user")
        return user

    def _find_by_email(self, email: str) -> User | None:
        for user in db.users.values():
            if user.email == email:
                return user
        return None


auth_service = AuthService()
