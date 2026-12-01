import os
import gradio as gr
from function_agent import run

print('Hello, how may i help you?.')

def chat(message, history, request: gr.Request):
    return run(message, session_id=request.session_hash)

demo=gr.ChatInterface(
    fn=chat,
    title="Upcode",
    description="A hobbyist-built AI assistant by Chris."
)

demo.launch(
    server_name="0.0.0.0",
    server_port=int(os.getenv("PORT", "7860")),
    share=False
)