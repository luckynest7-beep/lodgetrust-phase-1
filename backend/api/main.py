"""FastAPI HTTP Service for LodgeTrust Module B (Image Analysis).

How to run locally:
    cd project/backend
    pip install -r requirements.txt
    uvicorn api.main:app --reload --host 0.0.0.0 --port 8000
"""

from contextlib import asynccontextmanager
import io
import logging
import os
import sys
from pathlib import Path
from typing import List, Optional

from PIL import Image
from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware

try:
    from dotenv import load_dotenv
    # Load backend .env or project root .env
    load_dotenv()
    root_env = Path(__file__).resolve().parent.parent / ".env"
    if root_env.exists():
        load_dotenv(root_env)
    parent_root_env = Path(__file__).resolve().parent.parent.parent / ".env"
    if parent_root_env.exists():
        load_dotenv(parent_root_env)
except ImportError:
    pass

# Ensure image_analysis module directory is on sys.path
CURRENT_DIR = Path(__file__).resolve().parent
BACKEND_DIR = CURRENT_DIR.parent
IMAGE_ANALYSIS_DIR = BACKEND_DIR / "image_analysis"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))
if str(IMAGE_ANALYSIS_DIR) not in sys.path:
    sys.path.insert(0, str(IMAGE_ANALYSIS_DIR))

COMPLIANCE_RAG_DIR = BACKEND_DIR / "compliance_rag"
if not COMPLIANCE_RAG_DIR.exists():
    COMPLIANCE_RAG_DIR = BACKEND_DIR.parent / "compliance_rag"
if str(COMPLIANCE_RAG_DIR) not in sys.path:
    sys.path.insert(0, str(COMPLIANCE_RAG_DIR))

try:
    from compliance_check import check_compliance
except ImportError:
    check_compliance = None

try:
    from location_pricing import get_location_price_range
except ImportError:
    get_location_price_range = None

from ai_image_detector import detect_ai_generated  # noqa: E402
from clip_utils import embed_image  # noqa: E402
from combine_signals import combine_for_image, combine_for_listing  # noqa: E402
from furniture_detector import DEFAULT_EXPECTED_AMENITIES  # noqa: E402
from stolen_image import add_embedding, add_image, check_stolen, clear_index  # noqa: E402

# Import the refactored evaluator
from trust_evaluator import analyze_hotel_review

from api.schemas import (  # noqa: E402
    AiDetectorResult,
    AnalyzeImageResult,
    AnalyzeListingResponse,
    CityInfo,
    ComplianceResult,
    ExpectedAmenitiesResponse,
    FeatureVector,
    HealthResponse,
    HotelListing,
    HotelListResponse,
    LocationPriceResult,
    StolenAddResponse,
    StolenResetResponse,
    StolenResult,
    TrustEvaluationResult,
)
from api.seed_index import seed_dummy_index  # noqa: E402
from geocoding import geocode_address  # noqa: E402
from hotel_database import get_available_cities, init_hotel_database, query_hotels, get_chennai_geojson  # noqa: E402
from supabase_client import get_supabase  # noqa: E402

import tempfile

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("lodgetrust.api")

MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 MB
ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png", "image/jpg", "image/webp"}


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup hook to seed the FAISS index with demo images."""
    import asyncio
    logger.info("Initializing LodgeTrust API service...")

    def _seed():
        try:
            init_hotel_database()
            supabase = get_supabase()
            loaded_sb = 0
            if supabase:
                try:
                    import numpy as np
                    res = supabase.table("hotel_image_embeddings").select(
                        "hotel_name, image_filename, embedding"
                    ).execute()
                    for row in res.data or []:
                        emb = row.get("embedding")
                        if emb:
                            add_embedding(
                                np.array(emb, dtype=np.float32),
                                row.get("hotel_name") or "unknown_hotel",
                                row.get("image_filename") or "image.jpg",
                            )
                            loaded_sb += 1
                    logger.info(f"Hydrated FAISS index with {loaded_sb} embeddings from Supabase.")
                except Exception as sb_err:
                    logger.warning(f"Supabase FAISS hydration skipped: {sb_err}")
            count = seed_dummy_index()
            logger.info(f"Startup complete. Supabase={loaded_sb}, Demo={count} images in FAISS index.")
        except Exception as e:
            logger.warning(f"Demo FAISS index seeding status: {e}")

    asyncio.create_task(asyncio.to_thread(_seed))
    yield
    logger.info("Shutting down LodgeTrust API service.")


app = FastAPI(
    title="LodgeTrust Image Analysis API",
    description="HTTP API wrapping B1 stolen detection, B2 AI classification, and B3 quality/amenity feature vectors.",
    version="1.0.0",
    lifespan=lifespan,
)

# Configure CORS
frontend_origins_raw = os.environ.get(
    "FRONTEND_ORIGINS", "http://localhost:5173,http://localhost:3000"
)
allowed_origins = [origin.strip() for origin in frontend_origins_raw.split(",") if origin.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _validate_image_file(file: UploadFile, contents: bytes) -> None:
    """Validate file content type and size limits."""
    if len(contents) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File '{file.filename}' exceeds maximum allowed size of 10 MB.",
        )

    if file.content_type and file.content_type.lower() not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"File '{file.filename}' has unsupported media type '{file.content_type}'. Allowed types: PNG, JPEG, WEBP.",
        )


@app.get("/api/health", response_model=HealthResponse)
def health_check():
    """Health check endpoint."""
    return HealthResponse(status="ok")


@app.get("/api/expected-amenities", response_model=ExpectedAmenitiesResponse)
def get_expected_amenities():
    """Return the default expected amenities list for 3-star lodging."""
    return ExpectedAmenitiesResponse(expected_amenities=DEFAULT_EXPECTED_AMENITIES)


@app.post("/api/stolen/add", response_model=StolenAddResponse)
async def add_image_to_stolen_index(
    file: UploadFile = File(...),
    listing_id: str = Form(...),
    image_id: str = Form(...),
):
    """Add an uploaded image to the FAISS index under a listing_id + image_id."""
    contents = await file.read()
    _validate_image_file(file, contents)

    try:
        img = Image.open(io.BytesIO(contents)).convert("RGB")
        add_image(img, listing_id=listing_id, image_id=image_id)
        logger.info(f"Added image {image_id} under listing {listing_id} to FAISS index.")
        return StolenAddResponse(status="added", listing_id=listing_id, image_id=image_id)
    except Exception as e:
        logger.error(f"Error adding image {file.filename} to FAISS index: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to process image: {str(e)}",
        )


@app.post("/api/stolen/reset", response_model=StolenResetResponse)
def reset_stolen_index():
    """Reset the FAISS index and re-seed default demo images."""
    try:
        count = seed_dummy_index()
        return StolenResetResponse(
            status="reset",
            message=f"Index successfully reset and re-seeded with {count} demo images.",
        )
    except Exception as e:
        logger.error(f"Failed to reset FAISS index: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to reset index: {str(e)}",
        )


@app.post("/api/analyze", response_model=AnalyzeListingResponse)
async def analyze_images(
    files: List[UploadFile] = File(...),
    star_category: Optional[int] = Form(3),
    location: Optional[str] = Form(""),
    description: Optional[str] = Form(""),
    price: Optional[float] = Form(0.0),
    food_included: Optional[bool] = Form(False),
    food_description: Optional[str] = Form(""),
    hotel_name: Optional[str] = Form("")
):
    """Analyze one or more uploaded listing images across B1, B2, B3, and Module D."""
    if not files:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No files were provided for analysis.",
        )

    # Return stored analysis immediately if hotel_name and location already exist in Supabase
    clean_name = (hotel_name or "").strip()
    clean_loc = (location or "").strip()
    if clean_name and clean_loc:
        supabase = get_supabase()
        if supabase:
            try:
                existing = (
                    supabase.table("hotel_analyses")
                    .select("full_result")
                    .ilike("hotel_name", clean_name)
                    .ilike("raw_address", clean_loc)
                    .limit(1)
                    .execute()
                )
                if existing.data and existing.data[0].get("full_result"):
                    logger.info(f"Returning cached Supabase analysis for '{clean_name}' at '{clean_loc}'")
                    return existing.data[0]["full_result"]
            except Exception as e:
                logger.warning(f"Supabase cache lookup failed: {e}")

    pil_images: List[Image.Image] = []
    per_image_results: List[AnalyzeImageResult] = []

    for file in files:
        contents = await file.read()
        _validate_image_file(file, contents)

        try:
            img = Image.open(io.BytesIO(contents)).convert("RGB")
        except Exception as e:
            logger.warning(f"Could not decode image file '{file.filename}': {e}")
            per_image_results.append(
                AnalyzeImageResult(
                    filename=file.filename or "unknown",
                    errors=[f"Image decode error: {str(e)}"],
                )
            )
            continue

        pil_images.append(img)
        img_errors: List[str] = []

        # 1. B1 Stolen Image Detection (compare against hotel_name, then auto-index)
        current_hotel_name = (hotel_name or "").strip() or (location or "").strip() or "unknown_hotel"
        b1_res: Optional[StolenResult] = None
        try:
            raw_b1 = check_stolen(img, listing_id=current_hotel_name, threshold=0.90)
            b1_res = StolenResult(
                is_flagged=raw_b1.get("is_flagged", False),
                matched_listing_id=raw_b1.get("matched_listing_id"),
                matched_image_id=raw_b1.get("matched_image_id"),
                similarity_score=raw_b1.get("similarity_score", 0.0),
            )
            # Auto-index this image into live FAISS & persist to Supabase
            vec = embed_image(img)
            img_fname = file.filename or "image.jpg"
            add_embedding(vec, current_hotel_name, img_fname)
            supabase = get_supabase()
            if supabase:
                try:
                    supabase.table("hotel_image_embeddings").insert({
                        "hotel_name": current_hotel_name,
                        "image_filename": img_fname,
                        "embedding": vec.tolist(),
                    }).execute()
                except Exception as sb_ins_err:
                    logger.warning(f"Failed to persist image embedding to Supabase: {sb_ins_err}")
        except Exception as e:
            logger.warning(f"B1 stolen detection failed for '{file.filename}': {e}")
            img_errors.append(f"b1_stolen: {str(e)}")

        # 2. B2 AI-Generated Image Detection
        b2_res: Optional[AiDetectorResult] = None
        try:
            raw_b2 = detect_ai_generated(img)
            b2_res = AiDetectorResult(
                label=raw_b2.get("label", "Unknown"),
                confidence=raw_b2.get("confidence", 0.0),
                scores=raw_b2.get("scores", {}),
            )
        except Exception as e:
            logger.warning(f"B2 AI detection failed for '{file.filename}': {e}")
            img_errors.append(f"b2_ai_generated: {str(e)}")

        # 3. B3 Combined Feature Vector
        b3_res: Optional[FeatureVector] = None
        try:
            raw_b3 = combine_for_image(img)
            if "errors" in raw_b3:
                img_errors.extend(raw_b3["errors"])

            b3_res = FeatureVector(
                style_tier=raw_b3.get("style_tier"),
                style_confidence=raw_b3.get("style_confidence"),
                tier_scores=raw_b3.get("tier_scores"),
                aesthetic_score=raw_b3.get("aesthetic_score"),
                detected_objects=raw_b3.get("detected_objects", {}),
                amenity_completeness_score=raw_b3.get("amenity_completeness_score"),
                expected_amenities=raw_b3.get("expected_amenities", []),
                matched_amenities=raw_b3.get("matched_amenities", []),
                missing_amenities=raw_b3.get("missing_amenities", []),
                lighting_analysis=raw_b3.get("lighting_analysis"),
                color_analysis=raw_b3.get("color_analysis"),
                composite_aesthetic=raw_b3.get("composite_aesthetic"),
            )
        except Exception as e:
            logger.warning(f"B3 feature combination failed for '{file.filename}': {e}")
            img_errors.append(f"b3_feature_vector: {str(e)}")

        per_image_results.append(
            AnalyzeImageResult(
                filename=file.filename or "uploaded_image",
                b1_stolen=b1_res,
                b2_ai_generated=b2_res,
                b3_feature_vector=b3_res,
                errors=img_errors,
            )
        )

    # Compute listing-level aggregated feature vector
    if pil_images:
        try:
            raw_agg = combine_for_listing(pil_images)
            aggregated = FeatureVector(
                style_tier=raw_agg.get("style_tier"),
                style_confidence=raw_agg.get("style_confidence"),
                tier_scores=raw_agg.get("tier_scores"),
                aesthetic_score=raw_agg.get("aesthetic_score"),
                detected_objects=raw_agg.get("detected_objects", {}),
                amenity_completeness_score=raw_agg.get("amenity_completeness_score"),
                expected_amenities=raw_agg.get("expected_amenities", []),
                matched_amenities=raw_agg.get("matched_amenities", []),
                missing_amenities=raw_agg.get("missing_amenities", []),
                lighting_analysis=raw_agg.get("lighting_analysis"),
                color_analysis=raw_agg.get("color_analysis"),
                composite_aesthetic=raw_agg.get("composite_aesthetic"),
            )
        except Exception as e:
            logger.warning(f"Listing-level aggregation failed: {e}")
            aggregated = FeatureVector()
    else:
        aggregated = FeatureVector()


    # Run Compliance RAG on aggregated detected amenities + listing description claims
    compliance_res = None
    if check_compliance and star_category is not None:
        try:
            claimed = list(aggregated.detected_objects.keys()) if (aggregated and aggregated.detected_objects) else []
            # Extract common amenities claimed in description text
            if description:
                desc_lower = description.lower()
                amenity_keywords = {
                    "wifi": "Free WiFi",
                    "wi-fi": "Free WiFi",
                    "internet": "Free WiFi",
                    "ac": "Air Conditioning",
                    "air condition": "Air Conditioning",
                    "air-condition": "Air Conditioning",
                    "breakfast": "Breakfast Service",
                    "pool": "Swimming Pool",
                    "gym": "Fitness Center / Gym",
                    "tv": "Television",
                    "kettle": "Electric Kettle / Tea Maker",
                    "safe": "In-room Safe",
                    "parking": "Parking Facility",
                }
                for kw, standard_label in amenity_keywords.items():
                    if kw in desc_lower and standard_label not in claimed:
                        claimed.append(standard_label)

            comp_data = check_compliance(star_category, claimed)
            if "error" not in comp_data:
                compliance_res = ComplianceResult(**comp_data)
            else:
                logger.warning(f"Compliance RAG returned error: {comp_data['error']}")
                compliance_res = ComplianceResult(
                    star_claimed=star_category,
                    criteria_total=0,
                    criteria_met=0,
                    missing=[],
                    met_list=[],
                    compliance_ratio=0.0,
                    error=comp_data["error"]
                )
        except Exception as e:
            logger.error(f"Compliance RAG failed: {e}")
            compliance_res = ComplianceResult(
                star_claimed=star_category,
                criteria_total=0,
                criteria_met=0,
                missing=[],
                met_list=[],
                compliance_ratio=0.0,
                error=str(e)
            )

    # Trust Evaluation (Module E - LLM Integration)
    trust_eval_res = None
    if len(files) > 0 and description:
        try:
            first_file = files[0]
            await first_file.seek(0)
            file_bytes = await first_file.read()

            full_desc = description
            if food_included and food_description:
                full_desc += f"\nFood included: {food_description}"

            # Pass precomputed Module B and Module D to eliminate double-execution
            precomputed_b_dict = aggregated.dict() if hasattr(aggregated, 'dict') else {}
            precomputed_d_dict = compliance_res.dict() if (compliance_res and hasattr(compliance_res, 'dict')) else None

            eval_data = analyze_hotel_review(
                image_path=file_bytes,
                description=full_desc,
                claimed_price=price or 0.0,
                claimed_star_rating=star_category or 3,
                precomputed_mod_b=precomputed_b_dict,
                precomputed_mod_d=precomputed_d_dict
            )

            if eval_data and "final_trust_percentage" in eval_data:
                trust_eval_res = TrustEvaluationResult(
                    final_trust_percentage=eval_data["final_trust_percentage"],
                    price_plausibility_score=eval_data.get("price_plausibility_score", 0.0),
                    description_match_score=eval_data.get("description_match_score", 0.0),
                    estimated_price=eval_data.get("estimated_price"),
                    analysis_notes=eval_data.get("analysis_notes")
                )
        except Exception as e:
            logger.error(f"Trust Evaluation failed: {e}")

    # Location Price Range Estimation (RAG Benchmark)
    location_price_res = None
    if get_location_price_range:
        try:
            loc_data = get_location_price_range(location or "", star_category or 3, price)
            location_price_res = LocationPriceResult(**loc_data)
        except Exception as e:
            logger.warning(f"Location price RAG calculation failed: {e}")

    response_obj = AnalyzeListingResponse(
        results=per_image_results,
        aggregated=aggregated,
        compliance=compliance_res,
        location_price=location_price_res,
        trust_evaluation=trust_eval_res,
    )

    # Geocode address and persist to Supabase
    if location and location.strip():
        geo = await geocode_address(location)
        if not geo:
            response_obj.geocode_error = "missing_token_or_no_match"
        elif "error" in geo:
            response_obj.geocode_error = geo["error"]
        else:
            supabase = get_supabase()
            if not supabase:
                logger.warning("Supabase credentials not configured; skipping map pin persistence.")
                response_obj.geocode_error = "missing_supabase_credentials"
            else:
                try:
                    response_obj.map_pin_created = True
                    response_obj.matched_address = geo["matched_address"]
                    response_obj.latitude = geo["latitude"]
                    response_obj.longitude = geo["longitude"]

                    aes_score = None
                    if aggregated.composite_aesthetic:
                        aes_score = aggregated.composite_aesthetic.composite_score
                    elif aggregated.aesthetic_score is not None:
                        aes_score = aggregated.aesthetic_score

                    row = {
                        "hotel_name": (hotel_name or "").strip() or None,
                        "raw_address": location.strip(),
                        "matched_address": geo["matched_address"],
                        "latitude": geo["latitude"],
                        "longitude": geo["longitude"],
                        "claimed_star_rating": star_category,
                        "claimed_price": price,
                        "description": description or "",
                        "food_included": food_included,
                        "food_description": food_description or "",
                        "trust_score": trust_eval_res.final_trust_percentage if trust_eval_res else None,
                        "price_plausibility_score": trust_eval_res.price_plausibility_score if trust_eval_res else None,
                        "description_match_score": trust_eval_res.description_match_score if trust_eval_res else None,
                        "compliance_ratio": compliance_res.compliance_ratio if compliance_res else None,
                        "aesthetic_score": aes_score,
                        "audit_notes": trust_eval_res.analysis_notes if trust_eval_res else None,
                        "full_result": response_obj.model_dump(mode="json"),
                    }
                    supabase.table("hotel_analyses").upsert(
                        row, on_conflict="lat_rounded,lng_rounded"
                    ).execute()
                except Exception as e:
                    logger.warning(f"Failed to persist analysis to Supabase: {e}")
                    response_obj.map_pin_created = False
                    response_obj.geocode_error = "supabase_upsert_failed"

    return response_obj


@app.get("/api/location-price", response_model=LocationPriceResult)
async def check_location_price(
    location: str = Query(""),
    star_category: int = Query(3),
    price: Optional[float] = Query(None)
):
    """Retrieve expected price range benchmark for a specific location using RAG."""
    if not get_location_price_range:
        raise HTTPException(status_code=500, detail="Location pricing RAG module not loaded")
    data = get_location_price_range(location, star_category, price)
    return LocationPriceResult(**data)


# Phase 2: Hotel & Lodge Discovery Endpoints
@app.get("/api/cities", response_model=List[CityInfo])
async def list_supported_cities():
    """Retrieve list of supported Indian cities with center coordinates and lodging counts."""
    return get_available_cities()


def _fetch_supabase_hotels() -> List[HotelListing]:
    """Fetch user-analyzed hotels from Supabase hotel_analyses table."""
    supabase = get_supabase()
    if not supabase:
        return []
    try:
        res = supabase.table("hotel_analyses").select(
            "id, hotel_name, raw_address, matched_address, latitude, longitude, "
            "claimed_star_rating, claimed_price, trust_score, compliance_ratio, "
            "aesthetic_score, analyzed_at"
        ).order("analyzed_at", desc=True).execute()
        hotels: List[HotelListing] = []
        for row in res.data or []:
            lat = row["latitude"]
            lng = row["longitude"]
            hotels.append(
                HotelListing(
                    id=f"analyzed-{row['id']}",
                    name=row.get("hotel_name") or row.get("matched_address") or row.get("raw_address") or "Analyzed Property",
                    city="Analyzed",
                    state="India",
                    address=row.get("matched_address") or row.get("raw_address") or "",
                    latitude=lat,
                    longitude=lng,
                    coordinates=[lng, lat],
                    accommodation_type="User-submitted",
                    star_rating=row.get("claimed_star_rating") or 3,
                    price_per_night=float(row.get("claimed_price") or 0),
                    amenities=[],
                    has_phase1_analysis=True,
                    trust_score=row.get("trust_score"),
                    aesthetic_score=row.get("aesthetic_score"),
                    compliance_ratio=row.get("compliance_ratio"),
                    analysis_status="VERIFIED",
                    verified_date=str(row.get("analyzed_at") or "")[:10],
                )
            )
        return hotels
    except Exception as e:
        logger.warning(f"Failed to fetch hotels from Supabase: {e}")
        return []


@app.get("/api/hotels", response_model=HotelListResponse)
async def list_hotels(
    city: Optional[str] = Query(None, description="City name filter"),
    accommodation_type: Optional[str] = Query(None, description="Type filter"),
    min_stars: Optional[int] = Query(None, description="Minimum star rating (1-5)"),
    verified_only: bool = Query(False, description="Filter only listings with completed audits"),
    sort_by: str = Query("trust_score", description="Sort by: trust_score, price_asc, price_desc, stars_desc"),
    limit: int = Query(50, description="Max results")
):
    """Retrieve only analyzed hotels stored in Supabase hotel_analyses."""
    hotels = _fetch_supabase_hotels()

    if min_stars and min_stars > 0:
        hotels = [h for h in hotels if (h.star_rating or 0) >= min_stars]

    if sort_by == "price_asc":
        hotels.sort(key=lambda h: h.price_per_night or 0)
    elif sort_by == "price_desc":
        hotels.sort(key=lambda h: h.price_per_night or 0, reverse=True)
    elif sort_by == "stars_desc":
        hotels.sort(key=lambda h: h.star_rating or 0, reverse=True)
    else:
        hotels.sort(key=lambda h: h.trust_score or 0, reverse=True)

    return HotelListResponse(
        total=len(hotels),
        city=city,
        hotels=hotels[:limit],
    )


@app.get("/api/analyses/{analysis_id}")
async def get_stored_analysis(analysis_id: str):
    """Retrieve a stored full_result analysis from Supabase by ID."""
    supabase = get_supabase()
    if not supabase:
        raise HTTPException(status_code=503, detail="Supabase is not configured")
    clean_id = analysis_id.removeprefix("analyzed-")
    try:
        res = supabase.table("hotel_analyses").select("full_result").eq("id", clean_id).limit(1).execute()
        if not res.data:
            raise HTTPException(status_code=404, detail="Stored analysis not found")
        return res.data[0]["full_result"]
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error fetching stored analysis {analysis_id}: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch stored analysis")


@app.get("/api/geojson/chennai")
async def get_chennai_geojson_endpoint():
    """Retrieve GeoJSON feature collection of Supabase analyzed hotels."""
    data = {"type": "FeatureCollection", "features": []}
    supabase_hotels = _fetch_supabase_hotels()
    for h in supabase_hotels:
        data["features"].append({
            "type": "Feature",
            "geometry": {
                "type": "Point",
                "coordinates": [h.longitude, h.latitude],
            },
            "properties": {
                "id": h.id,
                "name": h.name,
                "trust_score": h.trust_score,
                "star_rating": h.star_rating,
                "accommodation_type": h.accommodation_type,
                "has_phase1_analysis": True,
            },
        })
    return data




