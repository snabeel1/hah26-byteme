# Template for backend/keys.py — copy this file to keys.py and fill in your values.
# keys.py is gitignored, so your keys never reach GitHub. Do NOT put keys in this example file.
# Values here override .env. Leave a value as "" to keep using .env (or demo mode).

# --- ElevenLabs check-in call (Conversational AI + Twilio) ---
ELEVENLABS_API_KEY = ""
ELEVENLABS_AGENT_ID = ""
ELEVENLABS_AGENT_PHONE_NUMBER_ID = ""
DEMO_STUDENT_PHONE = ""          # E.164 format, e.g. "+9715XXXXXXXX"

# --- Groq (reason classifier, Self-Advocate drafting, question tagger) ---
GROQ_API_KEY = ""
GROQ_MODEL = "openai/gpt-oss-120b"

# --- "1" = seeded results for calls (offline-safe demo), "0" = live calls ---
DEMO_MODE = "0"
