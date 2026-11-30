# Template for backend/keys.py — copy this file to keys.py and fill in your values.
# keys.py is gitignored, so your keys never reach GitHub. Do NOT put keys in this example file.
# Values here override .env. Leave a value as "" to keep using .env (or demo mode).

# --- Phone check-in call: ElevenLabs Conversational AI, calling out from your Twilio number ---
# Import the Twilio number into ElevenLabs once (ElevenLabs > Phone Numbers > Import from Twilio).
# ElevenLabs keeps the Twilio SID/token, so no Twilio credentials are needed here.
ELEVENLABS_API_KEY = ""
ELEVENLABS_AGENT_ID = ""
TWILIO_PHONE_NUMBER = ""        # your Twilio number, e.g. "+14155550123"
ELEVENLABS_AGENT_PHONE_NUMBER_ID = ""  # optional: found automatically from TWILIO_PHONE_NUMBER
DEMO_STUDENT_PHONE = ""          # who gets called, E.164 e.g. "+9715XXXXXXXX"

# --- Groq (reason classifier, Self-Advocate drafting, question tagger) ---
GROQ_API_KEY = ""
GROQ_MODEL = "openai/gpt-oss-120b"

# --- "1" = seeded results for calls (offline-safe demo), "0" = live calls ---
DEMO_MODE = "0"
