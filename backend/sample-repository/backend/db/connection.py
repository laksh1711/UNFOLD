from db.schema import TASK_COLUMNS, USER_COLUMNS
from models.task import Task
from models.user import User
from utils.hash import hash_password


class MemoryDB:
    def __init__(self) -> None:
        self.users: dict[str, User] = {}
        self.tasks: dict[str, Task] = {}
        self._seed()

    def _seed(self) -> None:
        owner = User(
            id="user-1",
            email="ada@helixboard.dev",
            password_hash=hash_password("password123"),
            name="Ada",
        )
        self.users[owner.id] = owner
        self.tasks["task-1"] = Task(
            id="task-1",
            title="Review authentication flow",
            owner_id=owner.id,
            status="open",
            created_at="2026-01-01",
        )

    def describe(self) -> dict:
        return {"users": USER_COLUMNS, "tasks": TASK_COLUMNS}


db = MemoryDB()
