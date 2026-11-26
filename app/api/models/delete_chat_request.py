from pydantic import BaseModel

class DeleteChatRequest(BaseModel):
    chat_id: str