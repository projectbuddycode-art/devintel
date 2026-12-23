from fastapi import FastAPI

app = FastAPI()

@app.get("/tasks")
def list_tasks():
    return []

def enqueue_refund(order_id: str) -> None:
    return None
