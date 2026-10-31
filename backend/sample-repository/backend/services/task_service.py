from uuid import uuid4

from db.connection import db
from models.task import Task
from services.auth_service import auth_service


class TaskService:
    def list_for_token(self, token: str) -> list[Task]:
        user = auth_service.current_user(token)
        return [task for task in db.tasks.values() if task.owner_id == user.id]

    def create(self, token: str, title: str) -> Task:
        user = auth_service.current_user(token)
        task = Task(
            id=str(uuid4()),
            title=title,
            owner_id=user.id,
            status="open",
            created_at="now",
        )
        db.tasks[task.id] = task
        return task


task_service = TaskService()
