from models.task import Task
from models.user import User


USER_COLUMNS = list(User.__dataclass_fields__.keys())
TASK_COLUMNS = list(Task.__dataclass_fields__.keys())
