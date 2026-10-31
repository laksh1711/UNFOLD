from fastapi import APIRouter, Header, HTTPException

from services.auth_service import auth_service

router = APIRouter(prefix="/auth")


@router.post("/login")
def login(payload: dict):
    try:
        result = auth_service.login(payload["email"], payload["password"])
        user = result["user"]
        return {"token": result["token"], "user": {"id": user.id, "email": user.email, "name": user.name}}
    except ValueError as exc:
        raise HTTPException(401, str(exc)) from exc


@router.get("/me")
def me(authorization: str = Header(default="")):
    token = authorization.replace("Bearer ", "")
    try:
        user = auth_service.current_user(token)
        return {"id": user.id, "email": user.email, "name": user.name}
    except ValueError as exc:
        raise HTTPException(401, str(exc)) from exc
