"""Supabase client helper for LodgeTrust backend."""

import os
from typing import Optional
from supabase import create_client, Client

_client: Optional[Client] = None


def get_supabase() -> Optional[Client]:
    """Return a singleton Supabase client, or None if credentials are not configured."""
    global _client
    if _client is None:
        url = os.environ.get("SUPABASE_URL", "").strip().rstrip("/")
        if url.endswith("/rest/v1"):
            url = url[: -len("/rest/v1")]
        key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()
        if not url or not key:
            return None
        _client = create_client(url, key)
    return _client
