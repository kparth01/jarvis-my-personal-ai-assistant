import os
import json
from fastapi import FastAPI, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

from stt.speech_to_text import SpeechToText
from llm.llm_call import LLMCall
from tts.text_to_speech import TextToSpeech
from api.models.user_message import UserMessage
import shutil, uuid as uuid_lib, os
from db.database import SessionLocal
from db.models import Chat
import logging
import uuid
from api.models.delete_chat_request import DeleteChatRequest


logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="VoiceAgent – Jarvis")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

OUTPUT_DIR = "outputs"
os.makedirs(OUTPUT_DIR, exist_ok=True)

stt = SpeechToText()
llm = LLMCall()
tts = TextToSpeech()


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.post("/audio")
async def chat(session_id: str = Form(...), audio: UploadFile = File(...)) -> FileResponse:
    # save incoming audio
    uuid = uuid_lib.uuid4()
    input_path = os.path.join(OUTPUT_DIR, f"request_{uuid}.wav")
    output_path = os.path.join(OUTPUT_DIR, f"response_{uuid}.wav")

    with open(input_path, "wb") as f:
        shutil.copyfileobj(audio.file, f)

    transcript = stt.generate_transcript(input_path)
    print("transcript", transcript)

    message: UserMessage = UserMessage(role="user", 
                                       content=transcript, 
                                       session_id=session_id)

    chat_history = get_chat_history(session_id)
    conv_hist = json.loads(chat_history.get("messages") or "[]")
        
    reply_text, topic = llm.generate_response(transcript=transcript,
                                         conv_hist=conv_hist)

    chat: Chat = update_chat(message, reply_text, topic)
    
    tts.generate_voice(llm_input=reply_text, output_path=output_path)

    # cleanup input
    os.remove(input_path)

    return FileResponse(output_path, media_type="audio/wav")


@app.post("/chat")
async def chat_pipeline(message: UserMessage):
    """Text-only endpoint: send a message, get a text reply."""
    chat_history = get_chat_history(message.session_id)
    conv_hist = json.loads(chat_history.get("messages") or "[]")
    reply_text, topic = llm.generate_response(message.content, conv_hist=conv_hist)
    chat: Chat = update_chat(message, reply_text, topic)
    return JSONResponse(
        content={"role": "assistant", 
                 "reply": reply_text,
                 "topic": chat.topic}
    )


@app.post("/add-new")
async def add_new():
    """Add new blank chat when user initializes new chats"""
    chat: Chat = create_chat(topic="New Chat")
    return JSONResponse(content={
            "topic": chat["topic"],
            "sessionId": chat["session_id"],
            "messages": chat["messages"]
        }
    )


@app.post("/delete-chat")
async def delete_chat(delete_chat_request: DeleteChatRequest):
    from fastapi import HTTPException
    """Delete the chats by user-id"""
    result: bool = delete_chat_session(chat_id=delete_chat_request.chat_id)
    if not result:
        raise HTTPException(status_code=404, detail="Chat not found")
    return { "deleted": True }


@app.delete("/context")
async def reset_context():
    """Clear the LLM conversation context."""
    llm.context.clear()
    return { "status": "context cleared" }


@app.get("/chat-history")
async def chat_history():
    """Return the chat history from DB to show on UI"""
    chats = get_topics()
    data = []
    for chat in chats:
        data.append({
            "topic": chat["topic"],
            "sessionId": chat["session_id"]
        })
    return JSONResponse(content={"history": data})


@app.post("/chat-history-messages")
async def chat_history(message: UserMessage):
    """Return historic messages for selected chats based on session id"""
    chat_messages_hist = get_chat_history(message.session_id)
    if chat_messages_hist.get("messages") is not None and len(str(chat_messages_hist.get("messages"))) > 0:
        messages_ob = json.loads(chat_messages_hist.get("messages") or "[]")
    else:
        messages_ob = []

    return JSONResponse(
        content={
            "topic": chat_messages_hist["topic"],
            "messages": messages_ob,
            "sessionId": chat_messages_hist["session_id"]
        }
    )


def update_chat(message: UserMessage, reply_text: str, topic: str) -> Chat:
    db = SessionLocal()
    try:
        chat = db.query(Chat).filter(Chat.session_id == message.session_id).first()

        new_message = {"role": "user", "content": message.content}
        assistant_message = {"role": "assistant", "content": reply_text}

        if chat is None:
            chat = Chat(
                session_id=message.session_id,
                topic=topic,
                messages=json.dumps([new_message, assistant_message])
            )
            db.add(chat)
            logger.info(f"Creating new chat history with for session_id {message.session_id}")
        else:
            existing = []
            if len(chat.messages) > 0:
                if isinstance(chat.messages, str):
                    existing = json.loads(chat.messages)
                
                existing.extend([new_message, assistant_message]) 
            else:
                existing.extend([new_message, assistant_message])

            chat.messages = json.dumps(existing)
            logger.info(f"Updating new chat history with for session_id {message.session_id}")
            
            if chat.topic is None or len(chat.topic) == 0 or chat.topic == "New Chat":
                chat.topic = llm.generate_topic(chat.messages)

            db.commit()
            db.refresh(chat)
            return chat
    except Exception as e:
        logger.error(f"Error occured while creating or updating chat history "
        "for session_id {message.session_id} error: {e}")
    finally:
        db.close()


def create_chat(topic: str) -> Chat:
    db = SessionLocal()

    try:
        session_id = str(uuid.uuid4())
        chat = Chat(
            session_id=session_id,
            topic=topic,
            messages=""
        )
        db.add(chat)
        db.commit()
        db.refresh(chat)

        logger.info(f"Creating new chat history with for session_id: {session_id}")
        return {
            "topic": chat.topic,
            "session_id": chat.session_id,
            "messages": chat.messages,
        }
    except Exception as e:
        logger.error(f"Error occured while creating or updating chat history "
                "for session_id {session_id}")
    finally:
        db.close()

    
        
    
def get_topics():
    db = SessionLocal()
    try:
        chats = db.query(Chat).all()
        chat_list = []
        for c in chats:
            chat_list.append({
                "topic": c.topic,
                "session_id": c.session_id
            })
        
        return chat_list
        # return [{"topic": chat.topic, "session_id": chat.session_id} for chat in chats]
    except Exception as e:
        logger.error(f"Error occured while fetching chat history {e}")
    finally:
        db.commit()
        db.close()


def get_chat_history(session_id: str):
    db = SessionLocal()
    try:
        chat_messages = db.query(Chat).filter(Chat.session_id == session_id)
        if chat_messages is None:
            return None
        return {
                "topic": chat_messages[0].topic,
                "messages": chat_messages[0].messages,
                "session_id": chat_messages[0].session_id
            }
    except Exception as e:
        logger.error(f"Error occured while fetching chat history {e}")
    finally:
        db.commit()
        db.close()


def delete_chat_session(chat_id: str) -> bool:
    db = SessionLocal()
    try:
        
        chat_messages = db.query(Chat).filter(Chat.session_id == chat_id).first()
        if chat_messages is None:
            print(f"No chat found for sessionId : {chat_id}")
            return False
        else: 
            db.delete(chat_messages)
            db.commit()

        return True
    except Exception as e:
        print(f"Error occured while trying to delete the chat: {e}")
        db.rollback
        return False
    finally:
        db.close()
        print(f"record delete for chat_id {chat_id}")
