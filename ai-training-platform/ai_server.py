"""
Flask-based AI inference server.
Serves the locally trained distilgpt2 model for the NutriFit backend.
Endpoint: POST /api/ai/chat
"""
import os
import sys
import logging
import torch
from pathlib import Path
from flask import Flask, request, jsonify

# Add the training platform to path
sys.path.insert(0, os.path.dirname(__file__))

from inference import InferenceEngine

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s | %(levelname)-8s | %(name)s | %(message)s')
logger = logging.getLogger("ai-server")

# Model directory
MODEL_DIR = os.environ.get(
    "AI_MODEL_DIR",
    r"models\nutrition-model\final"
)

# Initialize inference engine
logger.info(f"Initializing AI server with model: {MODEL_DIR}")
engine = InferenceEngine(MODEL_DIR)

app = Flask(__name__)

@app.route("/api/ai/chat", methods=["POST"])
def chat():
    """Handle AI chat requests from the NutriFit backend."""
    try:
        data = request.get_json()
        if not data or "message" not in data:
            return jsonify({
                "success": False,
                "error": "Message is required"
            }), 400

        message = data["message"]
        if not isinstance(message, str) or not message.strip():
            return jsonify({
                "success": False,
                "error": "Message must be a non-empty string"
            }), 400

        # Use instruction format that works best with the trained model
        prompt = (
            "### Instruction:\n"
            f"{message.strip()}\n\n"
            "### Response:"
        )

        response = engine.generate(prompt)

        # Clean up response
        response = response.strip()

        logger.info(f"AI request: '{message[:50]}...' -> '{response[:50]}...'")
        return jsonify({
            "success": True,
            "response": response,
            "model": "nutrition-workout-ai-lora",
            "provider": "custom"
        })

    except Exception as e:
        logger.error(f"AI chat error: {e}", exc_info=True)
        return jsonify({
            "success": False,
            "error": f"Failed to generate AI response: {str(e)}"
        }), 500

@app.route("/api/ai/health", methods=["GET"])
def health():
    """Health check endpoint."""
    return jsonify({
        "status": "ok",
        "model": "nutrition-workout-ai-lora",
        "provider": "custom",
        "model_dir": MODEL_DIR
    })

if __name__ == "__main__":
    port = int(os.environ.get("AI_SERVER_PORT", 8000))
    host = os.environ.get("AI_SERVER_HOST", "127.0.0.1")
    
    logger.info(f"Starting AI server on {host}:{port}")
    logger.info(f"Model loaded: {MODEL_DIR}")
    logger.info(f"Using instruction format: ### Instruction: ... ### Response:")
    
    app.run(host=host, port=port, debug=False)
