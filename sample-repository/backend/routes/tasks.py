from fastapi import APIRouter, Header, HTTPException

from services.task_service import task_service

router = APIRouter(prefix="/tasks")


@router.get("")
def list_tasks(authorization: str = Header(default="")):
    token = authorization.replace("Bearer ", "")
    try:
        return [task.__dict__ for task in task_service.list_for_token(token)]
    except ValueError as exc:
        raise HTTPException(401, str(exc)) from exc


@router.post("")
def create_task(payload: dict, authorization: str = Header(default="")):
    token = authorization.replace("Bearer ", "")
    try:
        task = task_service.create(token, payload["title"])
        return task.__dict__
    except ValueError as exc:
        raise HTTPException(401, str(exc)) from exc
