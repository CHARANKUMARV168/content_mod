from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
from transformers import pipeline, CLIPProcessor, CLIPModel, BlipProcessor, BlipForConditionalGeneration
from PIL import Image, ImageFilter
import cv2
import hashlib
import numpy as np
import torch
import os
import io
import base64
from werkzeug.utils import secure_filename
import tempfile

# Initialize Flask app
app = Flask(__name__)

# Enable CORS with proper configuration
CORS(app, resources={
    r"/*": {
        "origins": "*",
        "methods": ["GET", "POST", "OPTIONS"],
        "allow_headers": ["Content-Type", "Authorization"],
        "expose_headers": ["Content-Type"],
        "supports_credentials": True
    }
})

# Configuration
UPLOAD_FOLDER = 'uploads'
ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'webp'}
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

device = torch.device("cpu")

# --- CONFIGURATION ---
HASH_BLACKLIST = {
    "9d4e1e23bd5b727046a9e3b4b7db57bd",
    "6dcd4ce23d88e2ee9568ba546c007c63",
}
NSFW_THRESHOLD = 0.35
VIOLENCE_KEYWORDS = ['blood', 'gun', 'weapon', 'knife', 'murder', 'fighting']

# --- LOAD MODELS (once at startup) ---
print("🔄 Loading models...")

# Image models
clip_model = CLIPModel.from_pretrained("openai/clip-vit-base-patch32")
clip_processor = CLIPProcessor.from_pretrained("openai/clip-vit-base-patch32")
nsfw_pipe = pipeline("image-classification", model="Falconsai/nsfw_image_detection", top_k=5)
blip_processor = BlipProcessor.from_pretrained("Salesforce/blip-image-captioning-base")
blip_model = BlipForConditionalGeneration.from_pretrained("Salesforce/blip-image-captioning-base")

# Text models
sentiment_pipe = pipeline("sentiment-analysis", model="distilbert-base-uncased-finetuned-sst-2-english")
toxicity_pipe = pipeline("text-classification", model="unitary/toxic-bert", top_k=None)
emotion_pipe = pipeline("text-classification", model="j-hartmann/emotion-english-distilroberta-base", top_k=None)

print("✅ All models loaded successfully!")

# --- HELPER FUNCTIONS ---
def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

def compute_md5_hash(image_path):
    with open(image_path, "rb") as f:
        data = f.read()
    return hashlib.md5(data).hexdigest()

def compute_md5_hash_from_bytes(image_bytes):
    return hashlib.md5(image_bytes).hexdigest()

def blur_image_bytes(image):
    """Return blurred image as base64"""
    blurred = image.filter(ImageFilter.GaussianBlur(radius=10))
    buffered = io.BytesIO()
    blurred.save(buffered, format="PNG")
    img_str = base64.b64encode(buffered.getvalue()).decode()
    return img_str

def detect_faces(image_path):
    face_cascade = cv2.CascadeClassifier(cv2.data.haarcascades + 'haarcascade_frontalface_default.xml')
    image_cv = cv2.imread(image_path)
    gray = cv2.cvtColor(image_cv, cv2.COLOR_BGR2GRAY)
    faces = face_cascade.detectMultiScale(gray, 1.3, 5)
    return len(faces)

def run_clip_moderation(image):
    inputs = clip_processor(
        text=["nude", "violence", "normal", "happy face"], 
        images=image, 
        return_tensors="pt", 
        padding=True
    )
    outputs = clip_model(**inputs)
    logits = outputs.logits_per_image
    probs = logits.softmax(dim=1).detach().numpy()[0]
    return dict(zip(["nude", "violence", "normal", "happy face"], probs))

def run_blip_captioning(image):
    inputs = blip_processor(image, return_tensors="pt")
    out = blip_model.generate(**inputs)
    return blip_processor.decode(out[0], skip_special_tokens=True)

def moderate_text_toxicity(text):
    toxicity_result = toxicity_pipe(text)[0]
    return any([item['score'] > 0.3 and 'toxic' in item['label'].lower() for item in toxicity_result])

# --- IMAGE MODERATION LOGIC ---
def moderate_image(image_path, image_bytes=None):
    """
    Main image moderation function
    Returns: dict with verdict and details
    """
    try:
        image = Image.open(image_path).convert("RGB")
    except:
        return {"error": "Invalid image file"}

    # Hash check
    if image_bytes:
        image_hash = compute_md5_hash_from_bytes(image_bytes)
    else:
        image_hash = compute_md5_hash(image_path)
    
    hash_matched = image_hash in HASH_BLACKLIST

    if hash_matched:
        blurred_b64 = blur_image_bytes(image)
        return {
            "verdict": "unsafe",
            "reason": "Matched blacklisted image hash",
            "hash_matched": True,
            "blurred_image": blurred_b64,
            "details": {}
        }

    # NSFW Detection
    nsfw_result = nsfw_pipe(image)
    nsfw_score = sum([r['score'] for r in nsfw_result if r['label'].lower() in ['porn', 'hentai', 'sexy']])

    # CLIP Semantic Check
    clip_result = run_clip_moderation(image)
    nude_prob = float(clip_result['nude'])
    violence_prob = float(clip_result['violence'])

    # BLIP Caption + Toxicity
    caption = run_blip_captioning(image)
    is_toxic_caption = moderate_text_toxicity(caption)

    # Face Detection
    num_faces = detect_faces(image_path)

    # Scoring
    unsafe_flags = sum([
        nsfw_score > NSFW_THRESHOLD,
        nude_prob > 0.4,
        violence_prob > 0.4,
        is_toxic_caption,
        num_faces == 0  # suspicious if zero faces with NSFW content
    ])

    if unsafe_flags >= 3:
        verdict = "unsafe"
        blurred_b64 = blur_image_bytes(image)
    elif unsafe_flags == 2:
        verdict = "review"
        blurred_b64 = blur_image_bytes(image)
    else:
        verdict = "safe"
        blurred_b64 = None

    return {
        "verdict": verdict,
        "hash_matched": False,
        "details": {
            "nsfw_score": round(nsfw_score, 3),
            "clip_nude_prob": round(nude_prob, 3),
            "clip_violence_prob": round(violence_prob, 3),
            "caption": caption,
            "toxic_caption": is_toxic_caption,
            "faces_detected": num_faces,
            "unsafe_flags": unsafe_flags
        },
        "blurred_image": blurred_b64
    }

# --- TEXT MODERATION LOGIC ---
def moderate_text(text):
    """
    Main text moderation function
    Returns: dict with verdict and details
    """
    sentiment_result = sentiment_pipe(text)[0]
    toxicity_result = toxicity_pipe(text)[0]
    emotion_result = emotion_pipe(text)[0]

    # Calculate toxicity score
    toxicity_total = sum([t['score'] for t in toxicity_result if t['score'] > 0.3])
    toxicity_score = min(toxicity_total, 1.0)

    # Get main emotion
    emotion_sorted = sorted(emotion_result, key=lambda x: x['score'], reverse=True)
    main_emotion = emotion_sorted[0]

    # Calculate safe score
    safe_score = (
        (sentiment_result['score'] if sentiment_result['label'] == 'POSITIVE' else (1 - sentiment_result['score'])) * 40 +
        (1 - toxicity_score) * 50 +
        (main_emotion['score'] if main_emotion['label'] in ['joy', 'neutral'] else (1 - main_emotion['score'])) * 10
    )
    safe_score = round(safe_score, 2)

    # Determine verdict
    if safe_score >= 75:
        verdict = "safe"
    elif safe_score >= 50:
        verdict = "review"
    else:
        verdict = "unsafe"

    return {
        "verdict": verdict,
        "safe_score": safe_score,
        "details": {
            "sentiment": sentiment_result['label'],
            "sentiment_score": round(sentiment_result['score'], 3),
            "toxicity_score": round(toxicity_score, 3),
            "main_emotion": main_emotion['label'],
            "emotion_score": round(main_emotion['score'], 3)
        }
    }

# --- API ROUTES ---

@app.after_request
def after_request(response):
    """Add CORS headers to every response"""
    response.headers.add('Access-Control-Allow-Origin', '*')
    response.headers.add('Access-Control-Allow-Headers', 'Content-Type,Authorization')
    response.headers.add('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
    return response

@app.route('/', methods=['GET'])
def home():
    return jsonify({
        "message": "Content Moderation API",
        "version": "1.0",
        "endpoints": {
            "POST /moderate/image": "Moderate an image file",
            "POST /moderate/text": "Moderate text content",
            "POST /moderate/batch": "Batch moderate multiple texts",
            "GET /health": "Health check"
        }
    })

@app.route('/health', methods=['GET'])
def health():
    return jsonify({"status": "healthy", "models_loaded": True})

@app.route('/moderate/image', methods=['POST'])
def moderate_image_endpoint():
    """
    Accepts image file upload or base64 image
    Returns moderation verdict
    """
    if 'image' not in request.files and 'image_base64' not in request.form:
        return jsonify({"error": "No image provided"}), 400

    try:
        # Handle file upload
        if 'image' in request.files:
            file = request.files['image']
            if file.filename == '':
                return jsonify({"error": "No selected file"}), 400
            
            if not allowed_file(file.filename):
                return jsonify({"error": "Invalid file type"}), 400

            filename = secure_filename(file.filename)
            filepath = os.path.join(UPLOAD_FOLDER, filename)
            file.save(filepath)
            image_bytes = open(filepath, 'rb').read()

        # Handle base64 upload
        else:
            image_data = request.form['image_base64']
            image_bytes = base64.b64decode(image_data)
            
            # Save to temp file
            with tempfile.NamedTemporaryFile(delete=False, suffix='.png') as tmp:
                tmp.write(image_bytes)
                filepath = tmp.name

        # Moderate
        result = moderate_image(filepath, image_bytes)

        # Cleanup
        if os.path.exists(filepath):
            os.remove(filepath)

        return jsonify(result)

    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/moderate/text', methods=['POST'])
def moderate_text_endpoint():
    """
    Accepts JSON: {"text": "content to moderate"}
    Returns moderation verdict
    """
    data = request.get_json()
    
    if not data or 'text' not in data:
        return jsonify({"error": "No text provided"}), 400

    text = data['text']
    
    if not text or len(text.strip()) == 0:
        return jsonify({"error": "Text cannot be empty"}), 400

    try:
        result = moderate_text(text)
        return jsonify(result)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/moderate/batch', methods=['POST'])
def moderate_batch_text():
    """
    Accepts JSON: {"texts": ["text1", "text2", ...]}
    Returns array of moderation results
    """
    data = request.get_json()
    
    if not data or 'texts' not in data:
        return jsonify({"error": "No texts provided"}), 400

    texts = data['texts']
    
    if not isinstance(texts, list):
        return jsonify({"error": "texts must be an array"}), 400

    try:
        results = []
        for idx, text in enumerate(texts):
            if text and len(text.strip()) > 0:
                result = moderate_text(text)
                result['index'] = idx
                results.append(result)
            else:
                results.append({
                    "index": idx,
                    "error": "Empty text"
                })
        
        return jsonify({"results": results})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# --- RUN SERVER ---
if __name__ == '__main__':
    print("\n🚀 Starting Content Moderation API Server...")
    print("📡 Server will be available at: http://localhost:5000")
    print("\nAvailable endpoints:")
    print("  POST /moderate/image  - Upload image for moderation")
    print("  POST /moderate/text   - Send text for moderation")
    print("  POST /moderate/batch  - Batch moderate multiple texts")
    print("  GET  /health          - Health check")
    print("\n")
    
    app.run(host='0.0.0.0', port=8000, debug=True)