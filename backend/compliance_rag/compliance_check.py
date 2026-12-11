import os
import json
import re
import requests
from pathlib import Path
from typing import List, Dict, Any, Optional, Tuple

try:
    from dotenv import load_dotenv
    load_dotenv()
    # Check current dir, backend dir, and project root
    for env_candidate in [
        Path(__file__).resolve().parent / ".env",
        Path(__file__).resolve().parent.parent / ".env",
        Path(__file__).resolve().parent.parent / "backend" / ".env",
        Path(__file__).resolve().parent.parent.parent / ".env",
    ]:
        if env_candidate.exists():
            load_dotenv(env_candidate)
except ImportError:
    pass

from retrieval import get_criteria_for_star, retrieve_hracc_context

# Standardized, clean HRACC regulatory standards for lodging room classification
CANONICAL_STAR_CRITERIA: Dict[int, List[Dict[str, Any]]] = {
    1: [
        {
            "name": "Clean Bed & Fresh Bedding",
            "photo_objects": ["bed"],
            "synonyms": ["bed", "mattress", "linen", "bedding", "bedroom", "cot", "king", "queen", "twin"],
        },
        {
            "name": "Attached Bathroom with Hot/Cold Water",
            "photo_objects": ["toilet", "sink", "toothbrush", "hair drier"],
            "synonyms": ["bath", "toilet", "sink", "washroom", "shower", "geyser", "bathroom", "hot water", "ensuite"],
        },
        {
            "name": "Adequate Climate Ventilation / Fan",
            "photo_objects": [],
            "synonyms": ["fan", "ventilation", "ac", "a/c", "air condition", "air-condition", "window", "cooling", "climate"],
        },
        {
            "name": "Proper Room Lighting & Power Sockets",
            "photo_objects": ["clock", "tv"],
            "requires_good_lighting": True,
            "synonyms": ["lamp", "light", "lighting", "socket", "outlet", "switch", "power"],
        },
        {
            "name": "Daily Housekeeping & Hygiene Standards",
            "photo_objects": [],
            "requires_high_visual_quality": True,
            "synonyms": ["clean", "tidy", "housekeeping", "hygiene", "towel", "sanitized"],
        },
    ],
    2: [
        {
            "name": "Quality Bed & Clean Linen",
            "photo_objects": ["bed"],
            "synonyms": ["bed", "mattress", "linen", "bedding", "bedroom", "cot", "king", "queen"],
        },
        {
            "name": "Attached Bathroom with Hot/Cold Shower",
            "photo_objects": ["toilet", "sink", "toothbrush", "hair drier"],
            "synonyms": ["bath", "toilet", "sink", "washroom", "shower", "geyser", "sanitary", "bathroom", "hot water"],
        },
        {
            "name": "Air Conditioning or Adequate Cooling",
            "photo_objects": [],
            "synonyms": ["ac", "a/c", "air condition", "air-condition", "climate control", "cooling", "fan", "split ac"],
        },
        {
            "name": "Television with Cable Entertainment",
            "photo_objects": ["tv"],
            "synonyms": ["tv", "television", "entertainment", "cable", "screen", "smart tv", "led tv"],
        },
        {
            "name": "Wardrobe / Clothes Hanging Space",
            "photo_objects": ["suitcase", "backpack", "handbag"],
            "synonyms": ["wardrobe", "closet", "hanger", "cupboard", "almirah", "luggage", "storage"],
        },
        {
            "name": "Daily Housekeeping & Fresh Towels",
            "photo_objects": [],
            "requires_high_visual_quality": True,
            "synonyms": ["clean", "towel", "linen", "housekeeping", "room service", "tidy"],
        },
    ],
    3: [
        {
            "name": "Air Conditioning / Climate Control",
            "photo_objects": [],
            "synonyms": ["ac", "a/c", "air condition", "air-condition", "climate control", "cooling", "split ac", "hvac"],
        },
        {
            "name": "Private Bathroom with Hot Water & Toiletries",
            "photo_objects": ["toilet", "sink", "toothbrush", "hair drier"],
            "synonyms": ["bath", "toilet", "sink", "washroom", "shower", "geyser", "sanitary", "hot water", "bathroom", "toiletries"],
        },
        {
            "name": "Quality Bed & Fresh Premium Linen",
            "photo_objects": ["bed"],
            "synonyms": ["bed", "mattress", "linen", "bedding", "bedroom", "cushion", "cot", "king", "queen"],
        },
        {
            "name": "Flat-Screen Television with Cable/Satellite",
            "photo_objects": ["tv"],
            "synonyms": ["tv", "television", "entertainment", "screen", "monitor", "smart tv", "cable"],
        },
        {
            "name": "Complimentary High-Speed Wi-Fi",
            "photo_objects": [],
            "synonyms": ["wifi", "wi-fi", "internet", "broadband", "connectivity", "wireless"],
        },
        {
            "name": "Work Desk & Seating Chair",
            "photo_objects": ["chair", "couch", "dining table", "bench", "laptop"],
            "synonyms": ["chair", "seating", "table", "desk", "workstation", "armchair", "sofa", "couch", "dining table"],
        },
        {
            "name": "Wardrobe, Clothes Hangers & Luggage Space",
            "photo_objects": ["suitcase", "backpack"],
            "synonyms": ["wardrobe", "closet", "hanger", "cupboard", "almirah", "luggage", "rack", "storage"],
        },
        {
            "name": "Electric Kettle with Tea & Coffee Amenities",
            "photo_objects": ["microwave", "cup", "bottle"],
            "synonyms": ["kettle", "tea", "coffee", "maker", "beverage", "breakfast", "refreshment", "microwave", "electric kettle"],
        },
    ],
    4: [
        {
            "name": "Central Air Conditioning / Climate Control",
            "photo_objects": [],
            "synonyms": ["ac", "a/c", "air condition", "air-condition", "climate control", "cooling", "central ac", "hvac"],
        },
        {
            "name": "Premium Bathroom with Shower & Luxury Toiletries",
            "photo_objects": ["toilet", "sink", "toothbrush", "hair drier"],
            "synonyms": ["bath", "bathtub", "toilet", "sink", "washroom", "shower", "geyser", "sanitary", "hot water", "bathroom", "toiletries"],
        },
        {
            "name": "Luxury Bedding & High-Thread Linen",
            "photo_objects": ["bed"],
            "synonyms": ["bed", "mattress", "linen", "bedding", "bedroom", "cushion", "headboard", "king", "queen"],
        },
        {
            "name": "Flat-Screen Smart TV & Entertainment Hub",
            "photo_objects": ["tv"],
            "synonyms": ["tv", "television", "entertainment", "screen", "smart tv"],
        },
        {
            "name": "High-Speed Wi-Fi Internet Access",
            "photo_objects": [],
            "synonyms": ["wifi", "wi-fi", "internet", "broadband", "wireless"],
        },
        {
            "name": "Dedicated Work Desk & Ergonomic Chair",
            "photo_objects": ["chair", "couch", "dining table", "laptop"],
            "synonyms": ["chair", "seating", "table", "desk", "workstation", "armchair", "sofa", "couch"],
        },
        {
            "name": "Spacious Wardrobe & Luggage Rack",
            "photo_objects": ["suitcase", "backpack"],
            "synonyms": ["wardrobe", "closet", "hanger", "cupboard", "almirah", "luggage", "rack"],
        },
        {
            "name": "In-Room Electronic Safe / Locker",
            "photo_objects": [],
            "synonyms": ["safe", "locker", "security", "vault", "digital safe"],
        },
        {
            "name": "Electric Kettle & Beverage Station",
            "photo_objects": ["microwave", "cup", "bottle"],
            "synonyms": ["kettle", "tea", "coffee", "maker", "beverage", "breakfast", "microwave"],
        },
        {
            "name": "Mini-Fridge / In-Room Refrigerator",
            "photo_objects": ["refrigerator"],
            "synonyms": ["fridge", "refrigerator", "mini-bar", "minibar", "cooler"],
        },
    ],
    5: [
        {
            "name": "Individually Controlled Air Conditioning",
            "photo_objects": [],
            "synonyms": ["ac", "a/c", "air condition", "air-condition", "climate control", "hvac"],
        },
        {
            "name": "Luxury Marble Bathroom with Bathtub & Rain Shower",
            "photo_objects": ["toilet", "sink", "toothbrush", "hair drier"],
            "synonyms": ["bath", "bathtub", "toilet", "sink", "washroom", "shower", "hot water", "bathroom", "rain shower"],
        },
        {
            "name": "Plush King/Queen Bedding with Pillow Menu",
            "photo_objects": ["bed"],
            "synonyms": ["bed", "mattress", "linen", "bedding", "bedroom", "cushion", "king", "queen"],
        },
        {
            "name": "Large Smart Television / Entertainment Hub",
            "photo_objects": ["tv"],
            "synonyms": ["tv", "television", "screen", "smart tv"],
        },
        {
            "name": "High-Speed Seamless Wi-Fi Access",
            "photo_objects": [],
            "synonyms": ["wifi", "wi-fi", "internet", "broadband"],
        },
        {
            "name": "Executive Work Desk & Designer Seating",
            "photo_objects": ["chair", "couch", "dining table", "laptop"],
            "synonyms": ["chair", "table", "desk", "workstation", "armchair", "sofa", "couch", "seating"],
        },
        {
            "name": "Walk-In / Full Wardrobe with Electronic Safe",
            "photo_objects": ["suitcase"],
            "synonyms": ["wardrobe", "closet", "safe", "locker", "luggage"],
        },
        {
            "name": "In-Room Mini-Bar & Espresso / Kettle Amenities",
            "photo_objects": ["refrigerator", "microwave", "cup", "wine glass"],
            "synonyms": ["kettle", "coffee", "espresso", "tea", "fridge", "minibar", "mini-bar", "refrigerator", "microwave"],
        },
        {
            "name": "Bathrobes, Slippers & Luxury Toiletries",
            "photo_objects": [],
            "synonyms": ["bathrobe", "robe", "slippers", "towel", "toiletries", "amenities"],
        },
    ],
}


def clean_text_item(text: str) -> str:
    """Remove weird unicode bullet artifacts while preserving readable punctuation like hyphens."""
    clean = re.sub(r"[\uf0d8\uf0a7\u2022\*\#]", " ", text)
    clean = re.sub(r"\s+", " ", clean).strip(" -:\t\n")
    return clean


def _normalize_analysis_payload(
    claimed_amenities: List[str],
    analysis_data: Optional[Dict[str, Any]],
) -> Dict[str, Any]:
    """Combine legacy claimed_amenities list with full Module B + listing/food analysis payload."""
    data = dict(analysis_data or {})
    detected_objects: Dict[str, int] = {}
    raw_objs = data.get("detected_objects") or {}
    if isinstance(raw_objs, dict):
        for k, v in raw_objs.items():
            try:
                cnt = int(v)
            except (TypeError, ValueError):
                cnt = 1
            if cnt > 0:
                detected_objects[str(k).lower().strip()] = cnt

    matched_amenities = [str(a).lower().strip() for a in (data.get("matched_amenities") or []) if str(a).strip()]
    missing_amenities = [str(a).lower().strip() for a in (data.get("missing_amenities") or []) if str(a).strip()]

    # Merge legacy claimed_amenities (avoid dropping caller-supplied detections or keywords)
    claimed_clean = [str(a).strip() for a in (claimed_amenities or []) if str(a).strip()]

    lighting = data.get("lighting_analysis") or {}
    color = data.get("color_analysis") or {}
    composite = data.get("composite_aesthetic") or {}
    auth = data.get("authenticity_signals") or {}

    return {
        "hotel_name": str(data.get("hotel_name") or "").strip(),
        "location": str(data.get("location") or "").strip(),
        "claimed_price": data.get("claimed_price"),
        "description": str(data.get("description") or "").strip(),
        "food_included": bool(data.get("food_included", False)),
        "food_description": str(data.get("food_description") or "").strip(),
        "detected_objects": detected_objects,
        "matched_amenities": matched_amenities,
        "missing_amenities": missing_amenities,
        "amenity_completeness_score": data.get("amenity_completeness_score"),
        "style_tier": data.get("style_tier"),
        "style_confidence": data.get("style_confidence"),
        "aesthetic_score": data.get("aesthetic_score"),
        "composite_aesthetic_score": composite.get("composite_score") if isinstance(composite, dict) else None,
        "lighting_analysis": lighting if isinstance(lighting, dict) else {},
        "color_analysis": color if isinstance(color, dict) else {},
        "authenticity_signals": auth if isinstance(auth, dict) else {},
        "claimed_amenities": claimed_clean,
    }


def _evaluate_standard_evidence(
    crit: Dict[str, Any],
    signals: Dict[str, Any],
) -> Tuple[bool, str, str]:
    """Deterministically evaluate a canonical HRACC standard across photo detections, visual quality, and text.

    Returns:
        (is_met, source_label, evidence_text)
    """
    detected_objects: Dict[str, int] = signals["detected_objects"]
    matched_amenities: List[str] = signals["matched_amenities"]
    claimed_lower = [c.lower() for c in signals["claimed_amenities"]]
    desc_lower = signals["description"].lower()
    food_desc_lower = signals["food_description"].lower()
    combined_text = f"{desc_lower} {food_desc_lower}".strip()
    lighting = signals["lighting_analysis"]
    aesthetic_score = signals["composite_aesthetic_score"] or signals["aesthetic_score"] or 0.0

    photo_hits: List[str] = []
    text_hits: List[str] = []
    visual_hits: List[str] = []

    # 1. Photo Amenity Checker (YOLO detected_objects + matched_amenities)
    for obj in crit.get("photo_objects", []):
        obj_l = obj.lower()
        if obj_l in detected_objects:
            photo_hits.append(f"{obj_l} (x{detected_objects[obj_l]})")
        elif obj_l in matched_amenities:
            photo_hits.append(obj_l)

    # Also match any generic claimed_amenities entries that came from YOLO objects (not already counted)
    for obj_name, cnt in detected_objects.items():
        if obj_name in crit.get("synonyms", []) and not any(obj_name in h for h in photo_hits):
            photo_hits.append(f"{obj_name} (x{cnt})")

    # 2. Visual / Lighting / Quality Signals
    if crit.get("requires_good_lighting") and lighting:
        l_score = float(lighting.get("lighting_score") or 0.0)
        exp = str(lighting.get("exposure_category") or "")
        if lighting.get("is_balanced") or l_score >= 6.0 or exp == "well_exposed":
            visual_hits.append(f"Lighting {l_score:.1f}/10 ({exp or 'balanced'})")

    if crit.get("requires_high_visual_quality"):
        l_score = float(lighting.get("lighting_score") or 0.0) if lighting else 0.0
        if float(aesthetic_score or 0.0) >= 6.8 and (not lighting or l_score >= 6.5):
            visual_hits.append(
                f"Composite/Aesthetic {float(aesthetic_score):.1f}/10, {signals.get('style_tier') or 'verified'} presentation"
            )

    # 3. Listing Description, Food Info & Claimed Keywords
    synonyms = crit.get("synonyms", [])
    for syn in synonyms:
        syn_l = syn.lower()
        # Use word-boundary check for short tokens like 'ac', 'tv' to avoid substring false positives
        if len(syn_l) <= 3:
            if re.search(rf"\b{re.escape(syn_l)}\b", combined_text):
                text_hits.append(syn)
        else:
            if syn_l in combined_text:
                text_hits.append(syn)

    # Also check caller-provided claimed_amenities (excluding pure YOLO keys already in photo_hits)
    for claim in claimed_lower:
        if claim in detected_objects:
            continue
        if claim in crit["name"].lower() or any(
            (re.search(rf"\b{re.escape(syn.lower())}\b", claim) if len(syn) <= 3 else (syn.lower() in claim or claim in syn.lower()))
            for syn in synonyms
        ):
            if claim not in text_hits:
                text_hits.append(claim)

    # Food inclusion bonus for tea/coffee/breakfast/dining criteria
    if signals["food_included"] and any(w in crit["name"].lower() for w in ["kettle", "tea", "coffee", "beverage", "mini-bar"]):
        text_hits.append("food/breakfast service included")

    has_photo = bool(photo_hits)
    has_visual = bool(visual_hits)
    has_text = bool(text_hits)

    if not (has_photo or has_visual or has_text):
        return False, "Unconfirmed", "Not detected in uploaded photos or listing description"

    evidence_parts: List[str] = []
    if has_photo:
        evidence_parts.append("Photo Amenity Checker: " + ", ".join(dict.fromkeys(photo_hits)))
    if has_visual:
        evidence_parts.append("Visual/Lighting Analysis: " + ", ".join(dict.fromkeys(visual_hits)))
    if has_text:
        evidence_parts.append("Listing Description: " + ", ".join(dict.fromkeys(text_hits[:4])))

    if (has_photo or has_visual) and has_text:
        source = "Photo + Description"
    elif has_photo:
        source = "Photo Amenity Checker"
    elif has_visual:
        source = "Visual & Lighting"
    else:
        source = "Listing Description"

    return True, source, " | ".join(evidence_parts)


def check_compliance(
    star_category: int,
    claimed_amenities: List[str],
    analysis_data: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Cross-references ALL listing analysis data (YOLO photo amenities, Module B visual/lighting/style signals,
    B1/B2 authenticity, food info, and full listing description) against semantically retrieved HRACC RAG
    guidelines and canonical star-rating standards.
    """
    star_norm = max(1, min(5, star_category or 3))
    signals = _normalize_analysis_payload(claimed_amenities, analysis_data)

    canonical_standards = CANONICAL_STAR_CRITERIA.get(star_norm, CANONICAL_STAR_CRITERIA[3])
    canonical_names = [item["name"] for item in canonical_standards]

    # 1. Build a rich semantic RAG query from photo detections + visual signals + listing text
    obj_summary = ", ".join(f"{k} (x{v})" for k, v in signals["detected_objects"].items()) or "none"
    query_parts = [
        f"{star_norm}-Star HRACC hotel classification room amenities and facilities",
        f"detected room objects: {obj_summary}",
        f"style tier: {signals.get('style_tier') or 'standard'}",
    ]
    if signals["description"]:
        query_parts.append(f"listing description: {signals['description'][:400]}")
    if signals["food_included"] or signals["food_description"]:
        query_parts.append(f"food & dining: {signals['food_description'] or 'food included'}")
    rag_query = "; ".join(query_parts)

    rag_hits = retrieve_hracc_context(star_norm, rag_query, top_k=6)
    if not rag_hits:
        fallback_texts = get_criteria_for_star(star_norm) or []
        rag_hits = [
            {
                "title": f"HRACC {star_norm}-Star Guideline",
                "criteria_type": "HRACC Guidelines",
                "star_category": star_norm,
                "excerpt": clean_text_item(t)[:300],
                "relevance_score": None,
            }
            for t in fallback_texts[:6]
            if clean_text_item(t)
        ]

    # 2. Deterministic multimodal evaluation (baseline + photo-evidence guard)
    det_results: Dict[str, Tuple[bool, str, str]] = {}
    for crit in canonical_standards:
        det_results[crit["name"]] = _evaluate_standard_evidence(crit, signals)

    # 3. Attempt Gemini RAG Compliance Audit using ALL analysis signals + RAG chunks
    api_key = os.environ.get("GEMINI_API_KEY")
    llm_met_map: Dict[str, Dict[str, str]] = {}
    llm_missing_map: Dict[str, str] = {}
    llm_rag_summary = ""
    llm_success = False

    if api_key and api_key != "YOUR_GEMINI_API_KEY_HERE":
        rag_context_text = (
            "\n".join(
                f"- [{h.get('criteria_type', 'HRACC')} | Star {h.get('star_category', star_norm)}] {h.get('excerpt', '')}"
                for h in rag_hits
            )
            if rag_hits
            else "Official HRACC Classification Guidelines indexed in ChromaDB."
        )

        lighting = signals["lighting_analysis"]
        color = signals["color_analysis"]
        auth = signals["authenticity_signals"]
        analysis_snapshot = {
            "target_star_rating": star_norm,
            "photo_amenity_checker": {
                "detected_objects_with_counts": signals["detected_objects"],
                "matched_expected_amenities": signals["matched_amenities"],
                "missing_expected_amenities": signals["missing_amenities"],
                "amenity_completeness_score": signals["amenity_completeness_score"],
            },
            "visual_quality_signals": {
                "style_tier": signals["style_tier"],
                "style_confidence": signals["style_confidence"],
                "aesthetic_score": signals["aesthetic_score"],
                "composite_aesthetic_score": signals["composite_aesthetic_score"],
                "lighting_score": lighting.get("lighting_score"),
                "exposure_category": lighting.get("exposure_category"),
                "lighting_atmosphere": lighting.get("lighting_atmosphere"),
                "color_harmony_score": color.get("color_harmony_score"),
                "color_temperature": color.get("color_temperature"),
            },
            "image_authenticity_signals": auth,
            "listing_text_and_food": {
                "hotel_name": signals["hotel_name"],
                "location": signals["location"],
                "description": signals["description"],
                "food_included": signals["food_included"],
                "food_description": signals["food_description"],
                "claimed_keywords": signals["claimed_amenities"],
            },
        }

        prompt = f"""
You are an expert hotel compliance auditor verifying property listings according to official HRACC (Hotel & Restaurant Approval & Classification Committee) standards.

You MUST evaluate BOTH the visual photo analysis signals (YOLO Photo Amenity Checker, CLIP style tier, aesthetic & lighting quality, image authenticity) AND the listing description/food details together against the official {star_norm}-Star standards and RAG-retrieved HRACC regulatory clauses.

Full Multimodal Analysis Data:
{json.dumps(analysis_snapshot, indent=2)}

Official Required Standards for {star_norm}-Star Hotels (evaluate EVERY one of these exact standard names):
{json.dumps(canonical_names, indent=2)}

RAG-Retrieved HRACC Regulatory Context from Ministry of Tourism Knowledge Base:
{rag_context_text}

RULES:
1. If a standard is supported by `photo_amenity_checker.detected_objects_with_counts` or `matched_expected_amenities` (for example: bed -> Bedding; tv -> Television; toilet/sink -> Bathroom; chair/couch/dining table -> Work Desk & Seating; refrigerator -> Mini-Fridge; microwave/cup -> Electric Kettle/Beverage), mark it MET with source "Photo Amenity Checker" (or "Photo + Description" if also in description).
2. If supported by `lighting_analysis` or `visual_quality_signals`, cite those measurements.
3. If supported by `description` or `food_included`/`food_description`, mark it MET with source "Listing Description" (or "Photo + Description").
4. Only mark a standard MISSING if it is confirmed neither in the photo analysis outputs nor in the listing text.
5. Keep standard names aligned with the Official Required Standards list.

Return STRICT JSON matching this schema:
{{
  "rag_summary": "2-3 sentence synthesis connecting the photo amenity checker, visual/lighting signals, listing text, and HRACC RAG guidelines.",
  "criteria_met_list": [
    {{"standard": "Exact Standard Name", "source": "Photo Amenity Checker | Visual & Lighting | Listing Description | Photo + Description", "evidence": "Concise factual evidence"}}
  ],
  "missing_list": [
    {{"standard": "Exact Standard Name", "reason": "Not observed in photo detections or listing description"}}
  ]
}}
"""
        models_to_try = [
            os.environ.get("GEMINI_MODEL", "gemini-2.5-flash"),
            "gemini-2.5-flash",
            "gemini-2.0-flash",
            "gemini-flash-latest",
        ]
        models_to_try = list(dict.fromkeys(models_to_try))

        headers = {"Content-Type": "application/json"}
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"response_mime_type": "application/json"},
        }

        for model_name in models_to_try:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}"
            try:
                response = requests.post(url, headers=headers, json=payload, timeout=15)
                if response.status_code == 200:
                    data = response.json()
                    text = data["candidates"][0]["content"]["parts"][0]["text"]
                    result = json.loads(text)
                    raw_met = result.get("criteria_met_list", [])
                    raw_missing = result.get("missing_list", [])
                    llm_rag_summary = clean_text_item(str(result.get("rag_summary") or ""))

                    for item in raw_met:
                        if isinstance(item, dict):
                            std = clean_text_item(str(item.get("standard") or ""))
                            src = clean_text_item(str(item.get("source") or "Combined Analysis"))
                            evd = clean_text_item(str(item.get("evidence") or ""))
                        else:
                            std = clean_text_item(str(item))
                            src = "Combined Analysis"
                            evd = ""
                        if std and len(std) < 100:
                            llm_met_map[std] = {"source": src, "evidence": evd}

                    for item in raw_missing:
                        if isinstance(item, dict):
                            std = clean_text_item(str(item.get("standard") or ""))
                            rsn = clean_text_item(str(item.get("reason") or "Not observed in photo detections or listing description"))
                        else:
                            std = clean_text_item(str(item))
                            rsn = "Not observed in photo detections or listing description"
                        if std and std not in llm_met_map and len(std) < 100:
                            llm_missing_map[std] = rsn

                    if llm_met_map or llm_missing_map:
                        llm_success = True
                        break
            except Exception:
                continue

    # 4. Merge LLM results with deterministic photo-evidence guard so photo outputs are NEVER dropped
    verified_standards: List[Dict[str, str]] = []
    clean_met: List[str] = []
    clean_missing: List[str] = []

    for std_name in canonical_names:
        det_met, det_source, det_evidence = det_results[std_name]
        llm_entry = llm_met_map.get(std_name)

        if det_met:
            # Deterministic photo/text evidence confirmed this standard
            if llm_entry and llm_entry.get("evidence"):
                # Prefer combined photo+text attribution if deterministic saw photo or text
                final_source = (
                    "Photo + Description"
                    if ("Photo" in det_source and "Description" in llm_entry.get("source", ""))
                    or ("Photo" in llm_entry.get("source", "") and "Description" in det_source)
                    else det_source
                )
                final_evidence = det_evidence
                if "Photo" not in det_evidence and llm_entry["evidence"]:
                    final_evidence = f"{det_evidence} | {llm_entry['evidence']}"
            else:
                final_source = det_source
                final_evidence = det_evidence

            clean_met.append(std_name)
            verified_standards.append({
                "standard": std_name,
                "status": "MET",
                "source": final_source,
                "evidence": final_evidence,
            })
        elif llm_success and llm_entry:
            clean_met.append(std_name)
            verified_standards.append({
                "standard": std_name,
                "status": "MET",
                "source": llm_entry.get("source") or "RAG + Listing Analysis",
                "evidence": llm_entry.get("evidence") or "Verified by RAG compliance cross-check",
            })
        else:
            reason = llm_missing_map.get(std_name) or "Not observed in photo detections or listing description"
            clean_missing.append(std_name)
            verified_standards.append({
                "standard": std_name,
                "status": "UNCONFIRMED",
                "source": "Unconfirmed",
                "evidence": reason,
            })

    total_actionable = len(clean_met) + len(clean_missing)
    met_count = len(clean_met)
    compliance_ratio = round(met_count / total_actionable, 2) if total_actionable > 0 else 0.0

    if not llm_rag_summary:
        photo_items = ", ".join(f"{k} (x{v})" for k, v in signals["detected_objects"].items()) or "no YOLO objects"
        llm_rag_summary = (
            f"Evaluated {met_count}/{total_actionable} HRACC {star_norm}-Star standards using Photo Amenity Checker "
            f"({photo_items}), {signals.get('style_tier') or 'detected'} visual tier, "
            f"lighting score {signals['lighting_analysis'].get('lighting_score', 'N/A')}, "
            f"listing description, and {len(rag_hits)} retrieved HRACC regulatory clauses."
        )

    connected_signals = {
        "detected_objects": signals["detected_objects"],
        "matched_amenities": signals["matched_amenities"],
        "amenity_completeness_score": signals["amenity_completeness_score"],
        "style_tier": signals["style_tier"],
        "aesthetic_score": signals["composite_aesthetic_score"] or signals["aesthetic_score"],
        "lighting_score": signals["lighting_analysis"].get("lighting_score"),
        "exposure_category": signals["lighting_analysis"].get("exposure_category"),
        "food_included": signals["food_included"],
        "description_used": bool(signals["description"]),
        "authenticity_status": signals["authenticity_signals"].get("summary") if isinstance(signals["authenticity_signals"], dict) else None,
    }

    return {
        "star_claimed": star_norm,
        "criteria_total": total_actionable,
        "criteria_met": met_count,
        "missing": clean_missing,
        "compliance_ratio": compliance_ratio,
        "met_list": clean_met,
        "rag_summary": llm_rag_summary,
        "rag_chunks": rag_hits,
        "verified_standards": verified_standards,
        "connected_signals": connected_signals,
    }
