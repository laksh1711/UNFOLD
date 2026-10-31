import uvicorn

from app import app
from config import settings

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8088)
    print(f"Starting {settings.app_name}")
