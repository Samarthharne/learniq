# routes/assistant.py – Server-side proxy for Gemini AI
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
import os, requests as http_requests

assistant_bp = Blueprint('assistant', __name__, url_prefix='/api/assistant')

GEMINI_KEY = os.getenv('GEMINI_API_KEY', '')
GEMINI_MODEL = os.getenv('GEMINI_MODEL', 'gemini-2.0-flash')
SYSTEM_PROMPT = ("You are an expert sales and technical support agent for LearniQ, "
    "a coding education platform. Context: Integrated Monaco editor, Docker sandboxes, "
    "teacher dashboards, secure resource limiting, Vite/Flask stack. Keep answers concise.")


def _gemini(text, timeout=30):
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent?key={GEMINI_KEY}"
    resp = http_requests.post(url, json={"contents": [{"parts": [{"text": text}]}]}, timeout=timeout)
    resp.raise_for_status()
    cands = resp.json().get('candidates', [])
    if not cands:
        return None
    parts = cands[0].get('content', {}).get('parts', [])
    return parts[0].get('text', '') if parts else None


@assistant_bp.route('/chat', methods=['POST'])
@jwt_required()
def chat():
    """Proxy chat to Gemini
    ---
    tags: [Assistant]
    security: [{ Bearer: [] }]
    parameters:
      - in: body
        name: body
        required: true
        schema: { type: object, required: [message], properties: { message: { type: string } } }
    responses: { 200: { description: AI response } }
    """
    data = request.get_json(silent=True)
    if not data or not data.get('message', '').strip():
        return jsonify({'error': 'Message is required'}), 400
    if not GEMINI_KEY:
        return jsonify({'reply': 'AI assistant is not configured. Please contact support.'}), 200
    try:
        reply = _gemini(f"{SYSTEM_PROMPT}\n\nQuestion: {data['message'].strip()[:2000]}")
        return jsonify({'reply': reply or "I'm sorry, I couldn't process that."}), 200
    except Exception:
        return jsonify({'reply': 'AI assistant is temporarily unavailable. Please try again later.'}), 200


@assistant_bp.route('/generate-assignment', methods=['POST'])
@jwt_required()
def generate_assignment():
    """Generate assignment via Gemini (teachers only)
    ---
    tags: [Assistant]
    security: [{ Bearer: [] }]
    parameters:
      - in: body
        name: body
        required: true
        schema: { type: object, required: [prompt], properties: { prompt: { type: string }, context: { type: string } } }
    responses: { 200: { description: Generated JSON }, 503: { description: Unavailable } }
    """
    from models import User, db
    user = db.session.get(User, int(get_jwt_identity()))
    if not user or user.role != 'teacher':
        return jsonify({'error': 'Teachers only'}), 403
    data = request.get_json(silent=True)
    if not data or not data.get('prompt', '').strip():
        return jsonify({'error': 'Prompt is required'}), 400
    if not GEMINI_KEY:
        return jsonify({'error': 'AI assistant is not configured'}), 503

    sys_inst = (
        "You are an expert Computer Science educator for the LearniQ platform.\n"
        "Generate a complete coding assignment as a strict JSON object — no markdown, no code fences, only raw JSON.\n"
        "Schema: {\"title\":\"string\",\"description\":\"string (full problem statement)\","
        "\"language\":[\"python\"|\"java\"|\"cpp\"],\"duration_minutes\":number|null,"
        "\"max_attempts\":number|null,\"memory_limit\":number(MB),"
        "\"test_cases\":[{\"input\":\"string\",\"expected_output\":\"string\",\"is_sample\":boolean,\"points\":number}]}\n"
        "CRITICAL — test case \"input\" and \"expected_output\" fields must contain ONLY raw stdin text, "
        "exactly as a user would type it into a terminal (e.g. space-separated numbers, newline-separated lines). "
        "NEVER use Python/Java/C++ variable assignments, code snippets, or any language syntax in these fields. "
        "For example, if a problem reads an array then a target, a correct input is '4 2 7 1 9 5\\n7', "
        "NOT 'data = [4, 2, 7, 1, 9, 5]\\ntarget = 7'. "
        "Generate >=4 test cases (mix sample/hidden). Respond ONLY with raw JSON.")
    msg = f"Assignment prompt: {data['prompt'].strip()[:2000]}"
    ctx = data.get('context', '').strip()[:1000]
    if ctx:
        msg += f"\n\nAdditional context: {ctx}"
    try:
        raw = _gemini(f"{sys_inst}\n\n{msg}", timeout=60)
        if not raw:
            return jsonify({'error': 'AI returned no response'}), 502
        return jsonify({'generated': raw}), 200
    except Exception as e:
        import traceback; traceback.print_exc()
        return jsonify({'error': 'AI service temporarily unavailable'}), 503
