from dataclasses import dataclass


@dataclass
class Task:
    id: str
    title: str
    owner_id: str
    status: str
    created_at: str
