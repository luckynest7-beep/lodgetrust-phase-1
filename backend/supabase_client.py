"""Supabase client helper for LodgeTrust backend."""

import logging
import os
from typing import Any, Optional
from postgrest import SyncPostgrestClient
from supabase import create_client, Client

logger = logging.getLogger("lodgetrust.supabase")
_client: Optional[Any] = None


def get_supabase() -> Optional[Any]:
    """Return a singleton Supabase/PostgREST client, or None if credentials are not configured."""
    global _client
    if _client is None:
        url = os.environ.get("SUPABASE_URL", "").strip().rstrip("/")
        if url.endswith("/rest/v1"):
            url = url[: -len("/rest/v1")]
        key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()
        if not url or not key:
            return None
        try:
            _client = create_client(url, key)
        except Exception as exc:
            # supabase-py 2.4.x rejects newer sb_secret_/sb_publishable_ keys with a JWT regex check;
            # SyncPostgrestClient handles both legacy JWT and sb_secret_ keys for .table() queries.
            if key.startswith(("sb_secret_", "sb_publishable_")) or "Invalid API key" in str(exc):
                logger.info("Using SyncPostgrestClient for non-JWT Supabase API key.")
                _client = SyncPostgrestClient(
                    f"{url}/rest/v1",
                    headers={"apikey": key, "Authorization": f"Bearer {key}"},
                )
            else:
                raise
    return _client
