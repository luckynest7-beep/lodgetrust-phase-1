"""Multi-stage Geocoding helper for LodgeTrust (Direct Coords, Mapbox Search Box POI, Nominatim, Mapbox v5)."""

import os
import re
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import quote
import httpx

GEOCODE_V5_URL = "https://api.mapbox.com/geocoding/v5/mapbox.places/{}.json"
SEARCHBOX_FWD_URL = "https://api.mapbox.com/search/searchbox/v1/forward"
NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"

_PINCODE_RE = re.compile(r"\b([1-8]\d{5})\b")
_GMAPS_3D4D_RE = re.compile(r"!3d(-?\d{1,3}\.\d+)!4d(-?\d{1,3}\.\d+)")
_GMAPS_AT_RE = re.compile(r"@(-?\d{1,3}\.\d+),(-?\d{1,3}\.\d+)")
_GMAPS_Q_RE = re.compile(r"(?:[?&](?:q|ll)=|^\s*)(-?\d{1,3}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)")
_PLOT_PREFIX_RE = re.compile(
    r"^(?:plot\s*no\.?|door\s*no\.?|d\.?\s*no\.?|flat\s*no\.?|no\.?)\s*[a-z0-9/\-]+\s*,?\s*",
    re.IGNORECASE,
)


def extract_coordinates(text: str) -> Optional[Tuple[float, float]]:
    """Extract (latitude, longitude) from raw coordinates or a Google Maps URL."""
    if not text:
        return None
    for pattern in (_GMAPS_3D4D_RE, _GMAPS_AT_RE, _GMAPS_Q_RE):
        m = pattern.search(text)
        if m:
            lat, lng = float(m.group(1)), float(m.group(2))
            if -90.0 <= lat <= 90.0 and -180.0 <= lng <= 180.0:
                return lat, lng
    return None


def _extract_pincode(text: str) -> Optional[str]:
    m = _PINCODE_RE.search(text or "")
    return m.group(1) if m else None


def _clean_plot_prefix(address: str) -> str:
    return _PLOT_PREFIX_RE.sub("", (address or "").strip()).strip(" ,")


def _extract_city_pin_tail(address: str) -> str:
    parts = [p.strip() for p in (address or "").split(",") if p.strip()]
    if len(parts) >= 2:
        return ", ".join(parts[-2:])
    return (address or "").strip()


async def reverse_geocode(latitude: float, longitude: float) -> Optional[str]:
    """Resolve a human-readable address for user-picked coordinates."""
    mapbox_token = os.environ.get("MAPBOX_SERVER_TOKEN", "").strip()
    if not mapbox_token:
        return None
    try:
        async with httpx.AsyncClient(timeout=6.0) as client:
            resp = await client.get(
                GEOCODE_V5_URL.format(f"{longitude},{latitude}"),
                params={"access_token": mapbox_token, "limit": 1},
            )
        if resp.status_code == 200:
            features = resp.json().get("features", [])
            if features:
                return features[0].get("place_name")
    except Exception:
        pass
    return None


async def search_geocode_candidates(
    address: str,
    hotel_name: str = "",
    limit: int = 5,
) -> List[Dict[str, Any]]:
    """Return ranked geocoding candidates across exact coords, Mapbox Search Box POIs, Nominatim, and Mapbox v5."""
    raw_addr = (address or "").strip()
    clean_name = (hotel_name or "").strip()
    if not raw_addr and not clean_name:
        return []

    # 0. Exact coordinates or Google Maps URL pasted in address
    coords = extract_coordinates(raw_addr)
    if coords:
        lat, lng = coords
        rev = await reverse_geocode(lat, lng)
        return [{
            "name": clean_name or "Pinned Coordinates",
            "latitude": lat,
            "longitude": lng,
            "matched_address": rev or f"{lat:.6f}, {lng:.6f}",
            "source": "coordinates",
            "precision": "exact_coordinates",
        }]

    expected_pin = _extract_pincode(raw_addr)
    cleaned_addr = _clean_plot_prefix(raw_addr)
    tail_addr = _extract_city_pin_tail(raw_addr)
    mapbox_token = os.environ.get("MAPBOX_SERVER_TOKEN", "").strip()

    query_variants: List[str] = []
    if clean_name and raw_addr:
        if clean_name.lower() not in raw_addr.lower():
            query_variants.append(f"{clean_name}, {tail_addr}")
            query_variants.append(f"{clean_name}, {raw_addr}")
    if raw_addr:
        query_variants.append(raw_addr)
    if cleaned_addr and cleaned_addr not in query_variants:
        query_variants.append(cleaned_addr)
    if clean_name and clean_name not in query_variants:
        query_variants.append(clean_name)

    candidates: List[Dict[str, Any]] = []
    seen_coords = set()

    def _add_candidate(
        name: str,
        lat: float,
        lng: float,
        matched_address: str,
        source: str,
        precision: str,
        base_score: float,
    ) -> None:
        key = (round(lat, 4), round(lng, 4))
        if key in seen_coords:
            return
        seen_coords.add(key)

        score = base_score
        cand_pin = _extract_pincode(matched_address)
        if expected_pin:
            if cand_pin == expected_pin:
                score += 0.25
            elif cand_pin and cand_pin != expected_pin:
                # Penalize wrong-pincode street collisions (e.g. 600087 vs 600058)
                score -= 0.45

        if clean_name and (
            clean_name.lower() in (name or "").lower()
            or clean_name.lower() in (matched_address or "").lower()
        ):
            score += 0.30

        candidates.append({
            "name": name or clean_name or matched_address,
            "latitude": float(lat),
            "longitude": float(lng),
            "matched_address": matched_address,
            "source": source,
            "precision": precision,
            "_score": score,
        })

    async with httpx.AsyncClient(timeout=8.0) as client:
        # 1. Mapbox Search Box API v1 (finds named hotels/lodges & POIs accurately)
        if mapbox_token:
            for q in query_variants[:2]:
                try:
                    resp = await client.get(
                        SEARCHBOX_FWD_URL,
                        params={
                            "q": q,
                            "access_token": mapbox_token,
                            "country": "IN",
                            "limit": 4,
                        },
                    )
                    if resp.status_code == 200:
                        for f in resp.json().get("features", []):
                            props = f.get("properties") or {}
                            geom_coords = (f.get("geometry") or {}).get("coordinates")
                            if not geom_coords or len(geom_coords) < 2:
                                continue
                            ftype = props.get("feature_type") or "place"
                            pname = props.get("name") or ""
                            full_addr = props.get("full_address") or props.get("place_formatted") or pname
                            base = 0.90 if ftype == "poi" else (0.72 if ftype in ("address", "street") else 0.58)
                            _add_candidate(
                                name=pname,
                                lat=geom_coords[1],
                                lng=geom_coords[0],
                                matched_address=f"{pname}, {full_addr}".strip(", ") if pname and pname not in full_addr else full_addr,
                                source="mapbox_searchbox",
                                precision=ftype,
                                base_score=base,
                            )
                except Exception:
                    continue

        # 2. OpenStreetMap Nominatim (strong coverage for Indian hotels, localities & pincodes)
        for q in query_variants[:3]:
            try:
                resp = await client.get(
                    NOMINATIM_URL,
                    params={
                        "q": q,
                        "format": "json",
                        "limit": 3,
                        "countrycodes": "in",
                    },
                    headers={"User-Agent": "LodgeTrust/1.0 (hotel-verification)"},
                )
                if resp.status_code == 200:
                    for item in resp.json():
                        lat_s, lon_s = item.get("lat"), item.get("lon")
                        if not lat_s or not lon_s:
                            continue
                        itype = str(item.get("type") or item.get("class") or "place")
                        disp = str(item.get("display_name") or "")
                        is_hotel_poi = itype in ("hotel", "guest_house", "hostel", "motel", "resort", "tourism")
                        base = 0.92 if is_hotel_poi else (0.75 if itype in ("road", "residential", "suburb") else 0.62)
                        _add_candidate(
                            name=disp.split(",")[0].strip(),
                            lat=float(lat_s),
                            lng=float(lon_s),
                            matched_address=disp,
                            source="nominatim",
                            precision=itype,
                            base_score=base,
                        )
            except Exception:
                continue

        # 3. Mapbox Geocoding v5 fallback (with pincode fallback if street collided)
        if mapbox_token:
            v5_queries = [raw_addr or clean_name]
            if expected_pin:
                v5_queries.append(expected_pin)
            for q in v5_queries:
                if not q:
                    continue
                try:
                    resp = await client.get(
                        GEOCODE_V5_URL.format(quote(q, safe="")),
                        params={"access_token": mapbox_token, "country": "IN", "limit": 3},
                    )
                    if resp.status_code == 200:
                        for f in resp.json().get("features", []):
                            center = f.get("center")
                            if not center or len(center) < 2:
                                continue
                            rel = float(f.get("relevance") or 0.0)
                            if rel < 0.45:
                                continue
                            ptypes = f.get("place_type") or ["place"]
                            _add_candidate(
                                name=f.get("text") or "",
                                lat=center[1],
                                lng=center[0],
                                matched_address=f.get("place_name") or q,
                                source="mapbox_v5",
                                precision=ptypes[0],
                                base_score=0.55 + (rel * 0.25),
                            )
                except Exception:
                    continue

    candidates.sort(key=lambda c: c["_score"], reverse=True)
    result: List[Dict[str, Any]] = []
    for c in candidates[:limit]:
        c.pop("_score", None)
        result.append(c)
    return result


async def geocode_address(address: str, hotel_name: str = "") -> Optional[Dict[str, Any]]:
    """Geocode a hotel name + address using multi-stage lookup."""
    candidates = await search_geocode_candidates(address, hotel_name=hotel_name, limit=1)
    if not candidates:
        return None
    best = candidates[0]
    return {
        "latitude": best["latitude"],
        "longitude": best["longitude"],
        "matched_address": best["matched_address"],
        "source": best.get("source"),
        "precision": best.get("precision"),
    }
