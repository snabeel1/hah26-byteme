"""ElevenLabs Conversational AI: place an outbound Twilio call and fetch the result.

The calls go out from a Twilio number that has been imported into ElevenLabs (ElevenLabs holds
the Twilio credentials, so this app never needs a Twilio SID or auth token).

Endpoints (checked against the ElevenLabs API reference, Nov 2026):
  GET  https://api.elevenlabs.io/v1/convai/phone-numbers
       -> imported numbers, used to find the ID of TWILIO_PHONE_NUMBER
  POST https://api.elevenlabs.io/v1/convai/twilio/outbound-call
       body: agent_id, agent_phone_number_id, to_number,
             conversation_initiation_client_data.dynamic_variables
       -> { success, message, conversation_id, callSid }
  GET  https://api.elevenlabs.io/v1/convai/conversations/{conversation_id}[/audio]
       -> { status: initiated|in-progress|processing|done|failed,
            transcript: [...], analysis: { transcript_summary, data_collection_results } }
"""
from __future__ import annotations

import os
from datetime import datetime, timezone

import httpx

BASE = "https://api.elevenlabs.io"


def _headers() -> dict:
    return {"xi-api-key": os.environ["ELEVENLABS_API_KEY"]}


def _digits(number: str) -> str:
    return "".join(ch for ch in str(number) if ch.isdigit())


def list_phone_numbers() -> list[dict]:
    """GET /v1/convai/phone-numbers: the numbers imported into ElevenLabs (e.g. from Twilio)."""
    r = httpx.get(f"{BASE}/v1/convai/phone-numbers", headers=_headers(), timeout=30)
    r.raise_for_status()
    data = r.json()
    if isinstance(data, dict):  # tolerate a wrapped/paginated shape
        data = data.get("phone_numbers") or data.get("items") or []
    return data


_resolved_id: str | None = None


def agent_phone_number_id() -> str:
    """ElevenLabs' ID for the Twilio number the call goes out from.

    Use ELEVENLABS_AGENT_PHONE_NUMBER_ID if set; otherwise look up TWILIO_PHONE_NUMBER
    (the Twilio number itself, e.g. +1415...) among the numbers imported into ElevenLabs.
    """
    global _resolved_id
    explicit = os.environ.get("ELEVENLABS_AGENT_PHONE_NUMBER_ID")
    if explicit:
        return explicit
    if _resolved_id:
        return _resolved_id
    twilio = os.environ.get("TWILIO_PHONE_NUMBER")
    if not twilio:
        raise RuntimeError("Set TWILIO_PHONE_NUMBER (your Twilio number) or "
                           "ELEVENLABS_AGENT_PHONE_NUMBER_ID in backend/keys.py")
    numbers = list_phone_numbers()
    for n in numbers:
        if _digits(n.get("phone_number", "")) == _digits(twilio):
            pid = n.get("phone_number_id") or n.get("id")
            if pid:
                _resolved_id = pid
                return pid
    found = ", ".join(f"{n.get('phone_number')} ({n.get('provider')})" for n in numbers) or "none"
    raise RuntimeError(f"Twilio number {twilio} is not imported into ElevenLabs yet "
                       f"(numbers found: {found}). Import it under ElevenLabs > Phone Numbers.")


def place_call(to_number: str, dynamic_variables: dict) -> dict:
    body = {
        "agent_id": os.environ["ELEVENLABS_AGENT_ID"],
        "agent_phone_number_id": agent_phone_number_id(),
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
    meta = convo.get("metadata") or {}
    started = meta.get("start_time_unix_secs")
    return {
        "status": convo.get("status"),
        "conversation_id": convo.get("conversation_id"),
        "called_at": datetime.fromtimestamp(started, timezone.utc).isoformat() if started else None,
        "duration_secs": meta.get("call_duration_secs"),
        "has_audio": bool(convo.get("has_audio")),
        "reason_category": val("reason_category", "other"),
        "weak_topics": val("weak_topics", []),
        "requested_help": val("requested_help", "none"),
        "summary": val("summary") or analysis.get("transcript_summary"),
        "urgent": bool(val("urgent", False)),
        "transcript": transcript,
    }


def get_audio(conversation_id: str) -> bytes:
    """The call recording (MP3) for a finished conversation."""
    r = httpx.get(f"{BASE}/v1/convai/conversations/{conversation_id}/audio", headers=_headers(), timeout=60)
    r.raise_for_status()
    return r.content
