"""Async Mapbox Geocoding helper for LodgeTrust."""

import os
from urllib.parse import quote
import httpx

GEOCODE_URL = "https://api.mapbox.com/geocoding/v5/mapbox.places/{}.json"


async def geocode_address(address: str) -> dict | None:
    """Geocode a free-text address using Mapbox Geocoding API.

    Returns:
        {"latitude": float, "longitude": float, "matched_address": str}
        or None if token is missing, request fails, or confidence < 0.5.
    """
    mapbox_token = os.environ.get("MAPBOX_SERVER_TOKEN", "").strip()
    if not mapbox_token or not address or not address.strip():
        return None

    encoded_address = quote(address.strip(), safe="")
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(
                GEOCODE_URL.format(encoded_address),
                params={"access_token": mapbox_token, "limit": 1},
            )
        if resp.status_code != 200:
            return None
        data = resp.json()
        features = data.get("features", [])
        if not features:
            return None
        feature = features[0]
        relevance = feature.get("relevance", 0)
        if relevance < 0.5:
            return {"error": "low_confidence_match"}
        lng, lat = feature["center"]
        return {
            "latitude": lat,
            "longitude": lng,
            "matched_address": feature.get("place_name", address),
        }
    except Exception:
        return None
