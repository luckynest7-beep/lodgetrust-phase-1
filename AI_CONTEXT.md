# LodgeTrust — AI Session Context & Architecture Reference

> **Purpose:** Read this file first in a new AI conversation to understand the entire codebase, data flow, components, APIs, and environment without reading every source file.

## 1. Stack & Run Commands
- **Backend:** Python 3.13 + FastAPI + Uvicorn (`project/backend`)
  - Start: `cd project/backend && python -m uvicorn api.main:app --host 127.0.0.1 --port 8000`
  - Health: `GET http://127.0.0.1:8000/api/health`
- **Frontend:** React 18 + TypeScript + Vite + Mapbox GL (`project/frontend`)
  - Start: `cd project/frontend && npm run dev` (runs on `http://localhost:5173`, proxies `/api/*` → `:8000`)
  - Build check: `npm run build` (`tsc && vite build`)
- **Database:** Supabase (`hotel_analyses` table via `supabase-py` service role). Note: Legacy `lodgetrust.db` / `Map_Data` are **not** served on the map; only Supabase-persisted analyzed properties appear.

## 2. Environment Variables
- `backend/.env` (see `backend/.env.example`):
  - `GEMINI_API_KEY` — Gemini LLM (Module E trust arbitration & RAG fallback)
  - `HF_TOKEN` — Optional Hugging Face Hub token
  - `FRONTEND_ORIGINS` — CORS origins (`http://localhost:5173,http://localhost:3000`)
  - `MAPBOX_SERVER_TOKEN` — Server-side Mapbox Geocoding token
  - `SUPABASE_URL` — Project base URL (`https://<id>.supabase.co`; `supabase_client.py` auto-strips trailing `/rest/v1`)
  - `SUPABASE_SERVICE_ROLE_KEY` — Secret/service-role key (bypasses RLS)
- `frontend/.env`:
  - `VITE_MAPBOX_TOKEN` — Mapbox public token for map rendering & search

## 3. Directory & File Map
```text
project/
├── AI_CONTEXT.md                     # This token-saving architecture reference
├── README.md / agent_handoff.md      # Full project docs & history
├── backend/
│   ├── api/
│   │   ├── main.py                   # FastAPI app, lifespan FAISS seeding, all REST routes
│   │   ├── schemas.py                # Pydantic request/response models
│   │   └── seed_index.py             # Pre-seeds FAISS with demo_images/duplicate_*.jpg
│   ├── image_analysis/               # Module B: 5-layer vision pipeline
│   │   ├── combine_signals.py        # Orchestrates B1/B2/B3 per-image & listing aggregation
│   │   ├── clip_utils.py             # OpenAI CLIP ViT-L/14 loader & embeddings
│   │   ├── stolen_image.py           # B1: FAISS cosine similarity duplicate check
│   │   ├── ai_image_detector.py      # B2: SigLIP2 deepfake/AI-generated detector
│   │   ├── style_tier.py             # B3a: CLIP zero-shot tier (budget..luxury)
│   │   ├── aesthetic_score.py        # B3b: cafeai/cafe_aesthetic score (1-10)
│   │   ├── furniture_detector.py     # B3c: YOLO11l (yolo11l.pt) amenity detection
│   │   ├── lighting_analysis.py      # Exposure/lighting quality metrics
│   │   └── color_analysis.py         # Palette harmony & temperature metrics
│   ├── compliance_rag/               # Module D: HRACC Regulatory & Price RAG
│   │   ├── chroma_db/                # ChromaDB vector store (pre-indexed)
│   │   ├── chunks.json               # Parsed HRACC regulatory chunks
│   │   ├── retrieval.py              # SentenceTransformer (all-mpnet-base-v2) retriever
│   │   ├── compliance_check.py       # Star-rating criteria audit + Gemini fallback
│   │   ├── location_pricing.py       # Regional INR tariff benchmark evaluator
│   │   └── location_benchmarks.json  # Indian hospitality price benchmarks
│   ├── migrations/001_hotel_analyses.sql # Supabase table, coord dedupe index, role grants
│   ├── geocoding.py                  # Async Mapbox Geocoding (skips relevance < 0.5)
│   ├── supabase_client.py            # Singleton Supabase client
│   ├── trust_evaluator.py            # Module E: Gemini final trust score & audit notes
│   ├── hotel_database.py             # City coordinates helper (get_available_cities)
│   └── yolo11l.pt                    # YOLO11 Large weights (~51 MB)
└── frontend/
    ├── public/background.mp4         # Ambient looping background video
    └── src/
        ├── App.tsx                   # Top tabs, analyze flow, geocode banner, Read-Only Stored Analysis view
        ├── App.css                   # Glacier glassmorphism theme & styles
        ├── lib/api.ts                # Typed fetch wrappers for all backend endpoints
        └── components/
            ├── HotelDiscoveryView.tsx # Mapbox map + cards (Supabase-only pins, "View stored analysis" action)
            ├── TrustEvaluationForm.tsx# Multi-image dropzone + address/price/stars/description form + HotelMap picker
            ├── HotelMap.tsx          # Mapbox geocoder search widget inside form
            ├── AnalyzeResults.tsx    # Segmented per-photo & aggregate results (supports readOnly prop)
            ├── FeatureVectorPanel.tsx# Style tier, aesthetic score, lighting, color palette, YOLO amenities
            ├── StolenPanel.tsx       # B1 duplicate match display
            ├── AiGenPanel.tsx        # B2 Real vs AI-generated probabilities
            ├── CompliancePanel.tsx   # Module D HRACC criteria met/missing
            ├── LocationPricingPanel.tsx # Regional INR price plausibility gauge
            ├── SeedIndexPanel.tsx    # FAISS index add/reset controls (hidden in readOnly mode)
            └── ErrorBanner.tsx       # Error/warning banner
```

## 4. Key API Endpoints (`backend/api/main.py`)
- `GET /api/health` → `{"status": "ok"}`
- `POST /api/analyze` → Runs Module B (vision) → D (compliance + pricing RAG) → E (Gemini trust evaluation) → `geocode_address(location)` → upserts into Supabase `hotel_analyses` on `(lat_rounded, lng_rounded)` → returns `AnalyzeListingResponse` with `map_pin_created`, `matched_address`, `latitude`, `longitude`, `geocode_error`.
- `GET /api/hotels` → Queries **only** Supabase `hotel_analyses` (IDs prefixed `"analyzed-{uuid}"`, `has_phase1_analysis: true`, `analysis_status: "VERIFIED"`). Supports `min_stars`, `sort_by`, `limit`.
- `GET /api/analyses/{analysis_id}` → Strips `"analyzed-"` prefix, fetches `full_result` JSONB from `hotel_analyses` for instant read-only rendering without re-running ML pipelines.
- `GET /api/geojson/chennai` → GeoJSON `FeatureCollection` of Supabase `hotel_analyses` pins.
- `GET /api/cities` → Indian city centers for quick map navigation.
- `POST /api/stolen/add` & `POST /api/stolen/reset` → Manage B1 FAISS index.

## 5. Supabase Schema (`hotel_analyses`)
- Key columns: `id (uuid PK)`, `raw_address`, `matched_address`, `latitude`, `longitude`, `lat_rounded` & `lng_rounded` (generated `round(..., 4)` with unique index `hotel_analyses_coord_dedupe`), `claimed_star_rating`, `claimed_price`, `description`, `food_included`, `food_description`, `trust_score`, `price_plausibility_score`, `description_match_score`, `compliance_ratio`, `aesthetic_score`, `audit_notes`, `full_result (jsonb)`, `analyzed_at`, `updated_at`.
- RLS is enabled; backend accesses via `service_role` (`GRANT ALL PRIVILEGES ON TABLE public.hotel_analyses TO service_role`).
