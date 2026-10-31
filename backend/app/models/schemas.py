from typing import Any, Literal

from pydantic import BaseModel, Field


AnalysisStage = Literal[
    "uploaded",
    "fetching",
    "extracting",
    "scanning",
    "detecting_imports",
    "identifying_entry_points",
    "building_graph",
    "generating_summaries",
    "ready",
    "failed",
]


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    message: str
    selected_file_id: str | None = None
    history: list[ChatMessage] = Field(default_factory=list)


class ImpactRequest(BaseModel):
    file_id: str


class FileSummaryRequest(BaseModel):
    file_id: str | None = None


class GitHubImportRequest(BaseModel):
    url: str = Field(min_length=1, max_length=500)


class BlobUploadRequest(BaseModel):
    pathname: str = Field(min_length=1, max_length=950)
    filename: str = Field(min_length=1, max_length=255)
