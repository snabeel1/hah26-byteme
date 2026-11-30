"""ElevenLabs Conversational AI: place an outbound Twilio call and fetch the result.

Endpoints (checked against the ElevenLabs API reference, Nov 2026):
  POST https://api.elevenlabs.io/v1/convai/twilio/outbound-call
       body: agent_id, agent_phone_number_id, to_number,
             conversation_initiation_client_data.dynamic_variables
       -> { success, message, conversation_id, callSid }
  GET  https://api.elevenlabs.io/v1/convai/conversations/{conversation_id}
       -> { status: initiated|in-progress|processing|done|failed,
            transcript: [...], analysis: { transcript_summary, data_collection_results } }
"""
from __future__ import annotations

import os

import httpx

BASE = "https://api.elevenlabs.io"


def _headers() -> dict:
    return {"xi-api-key": os.environ["ELEVENLABS_API_KEY"]}


def place_call(to_number: str, dynamic_variables: dict) -> dict:
    body = {
        "agent_id": os.environ["ELEVENLABS_AGENT_ID"],
        "agent_phone_number_id": os.environ["ELEVENLABS_AGENT_PHONE_NUMBER_ID"],
        "to_number": to_number,
        "conversation_initiation_client_data": {"dynamic_variables": dynamic_variables},
    }
    r = httpx.post(f"{BASE}/v1/convai/twilio/outbound-call", json=body,
                   headers=_headers(), timeout=30)
    r.raise_for_status()
    return r.json()


def get_conversation(conversation_id: str) -> dict:
    r = httpx.get(f"{BASE}/v1/convai/conversations/{conversation_id}",
                  headers=_headers(), timeout=30)
    r.raise_for_status()
    return r.json()


def parse_result(convo: dict) -> dict:
    """Normalise the conversation payload into what the dashboard shows."""
    analysis = convo.get("analysis") or {}
    dc = analysis.get("data_collection_results") or {}

    def val(key, default=None):
        v = dc.get(key)
        if isinstance(v, dict):
            v = v.get("value")
        return v if v not in (None, "") else default

    transcript = [{"role": t.get("role"), "text": t.get("message")}
                  for t in (convo.get("transcript") or []) if t.get("message")]
    return {
        "status": convo.get("status"),
        "reason_category": val("reason_category", "other"),
        "weak_topics": val("weak_topics", []),
        "requested_help": val("requested_help", "none"),
        "summary": val("summary") or analysis.get("transcript_summary"),
        "urgent": bool(val("urgent", False)),
        "transcript": transcript,
    }
