"""Interpret explicit requests conservatively before any ticket write."""

import re

TICKET = re.compile(
    r"\b(?:create|open|submit|file|raise|log|start|make|send|put in|set up|"
    r"(?:i|we) (?:need|want|would like)|i'd like|can i get|could i get)"
    r"(?: (?:me|us))?(?: (?:a|an|one|new|another|my|the|it|help ?desk|service|support)){0,5}"
    r" ticket\b"
)
ESCALATE = re.compile(
    r"\b(?:still (?:not|isn't|is not|doesn't|does not|won't|can't|cannot|fails?|broken|down|"
    r"having|getting|unable|disconnecting)|(?:didn't|doesn't|did not|does not) work|"
    r"unresolved|human (?:agent|support)|escalate|(?:need|want) (?:human |it )?support|"
    r"(?:speak|talk) to (?:a )?(?:person|human|technician))\b"
)
NO_WRITE = re.compile(
    r"\b(?:don't|do not|dont|never|no need|without|avoid|cancel|already|existing|"
    r"how (?:can|do|would|should) (?:i|we|you)|how to|what happens|"
    r"can you explain|should i|if i|ticket (?:status|number)|my (?:open |existing )?ticket|"
    r"status of|have an open ticket|an open ticket|no ticket|not to|please not|"
    r"it-[a-z0-9-]+|verification code|(?:password|passcode|otp) (?:is|=))\b"
    r"|(?:password|passcode|otp)\s*[:=]|ticket\s*#?\d"
)


def normalize(message: str) -> str:
    return " ".join(message.lower().replace("’", "'").split())


def may_write(message: str) -> bool:
    return not NO_WRITE.search(normalize(message))
