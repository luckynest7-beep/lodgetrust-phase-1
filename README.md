# LodgeTrust — Multimodal Hotel Trust, HRACC Compliance RAG & Map Discovery

Full end-to-end system for LodgeTrust listing verification and geospatial discovery, combining a 5-layer Python ML vision pipeline (`backend/image_analysis/`), a multimodal HRACC regulatory & pricing RAG engine (`backend/compliance_rag/`), a FastAPI HTTP REST service (`backend/api/`), Supabase persistence, and a React + Vite + TypeScript + Mapbox web interface (`frontend/`).

---

## Repository Structure

```text
lodgetrust-phase-1/
├── backend/                             # Python FastAPI Service, ML Pipelines & Compliance RAG
│   ├── api/                             # FastAPI HTTP REST Service & routes
│   │   ├── main.py                      # Application endpoints, CORS, /api/analyze & /api/geocode/search
│   │   ├── schemas.py                   # Pydantic request/response schemas (incl. RAG clauses & evidence)
│   │   └── seed_index.py                # Startup B1 index pre-seeding helper
│   ├── image_analysis/                  # 5-Layer ML Vision Pipeline (CLIP, SigLIP2, YOLO11, BEiT)
│   │   └── stolen_image.py              # B1 duplicate detection (FAISS IndexFlatIP + NumPy fallback)
│   ├── compliance_rag/                  # Module D: HRACC Regulatory RAG & Regional Pricing
│   │   ├── chroma_db/                   # ChromaDB vector store
│   │   ├── chunks.json                  # Parsed HRACC regulatory chunks (incl. Annexure III)
│   │   ├── retrieval.py                 # Semantic SentenceTransformer retriever (all-mpnet-base-v2)
│   │   ├── compliance_check.py          # Multimodal star-category auditor (photos + text + lighting + food)
│   │   ├── location_pricing.py          # Regional tariff benchmark evaluator
│   │   └── location_benchmarks.json     # Baseline Indian hospitality prices
│   ├── geocoding.py                     # Multi-stage geocoder (coords/GMaps URL, Mapbox Search Box POI, Nominatim, PIN-checked v5)
│   ├── hotel_database.py                # City coordinates & lodging catalog helpers
│   ├── migrations/                      # Supabase SQL migrations (hotel_analyses, hotel_image_embeddings)
│   ├── supabase_client.py               # Supabase/PostgREST client (supports JWT and sb_secret_ keys)
│   ├── trust_evaluator.py               # Module E: Gemini trust orchestrator
│   ├── .env.example                     # Backend environment variable template
│   └── requirements.txt                 # Backend Python dependencies
├── frontend/                            # React + Vite + TypeScript Web UI
│   ├── src/                             # Auditor form, interactive map pin picker, & Discovery Explorer
│   ├── vite.config.ts                   # Vite dev proxy configuration (/api -> :8000)
│   └── package.json
└── README.md
```

---

## Key Capabilities & Recent Updates

- **Multimodal HRACC Compliance RAG (Module D):**
  - `retrieval.py` performs semantic search across ChromaDB (`chunks.json` fallback) prioritizing **HRACC Annexure III** facility & room checklist standards over administrative/fee text.
  - `compliance_check.py` connects **all** analysis data — YOLO photo amenity detections (`detected_objects`, `matched_amenities`), visual & lighting metrics (`style_tier`, `aesthetic_score`, `lighting_analysis`, `color_analysis`), B1/B2 authenticity signals, `food_included`/`food_description`, and the full listing description — with a deterministic photo-evidence guard.
  - Returns both the **RAG audit output** (`rag_summary`, retrieved `rag_chunks`, `connected_signals`) and **per-standard verification evidence** (`verified_standards` with source badges: *Photo Amenity Checker*, *Visual & Lighting*, *Listing Description*, *Photo + Description*), rendered in `CompliancePanel.tsx`.
- **Accurate Hotel Positioning & Interactive Map Pin Picker:**
  - `geocoding.py` supports direct `lat, lng` coordinates and Google Maps URLs, plus multi-stage `hotel_name + location` resolution across **Mapbox Search Box API v1** (hotel/lodging POIs), **OpenStreetMap Nominatim** (`countrycodes=in`), and pincode-validated **Mapbox Geocoding v5**.
  - `GET /api/geocode/search` powers **"Find & Preview Pin"** and **"Pin Manually on Map"** in `TrustEvaluationForm.tsx` / `HotelMap.tsx` (rendered with `mapbox://styles/mapbox/streets-v12`), allowing users to select candidates or drag a pin to the exact building before submitting `latitude` & `longitude` to `POST /api/analyze`.
- **Supabase & B1 Index Resilience:**
  - `supabase_client.py` supports both legacy `service_role` JWT keys and newer `sb_secret_...` keys via `SyncPostgrestClient` fallback.
  - `stolen_image.py` includes a pure-NumPy `IndexFlatIP` fallback when native `_swigfaiss` cannot be loaded.

---

## Machine Learning Models Overview

| Signal Layer | Model / Architecture | Checkpoint / Source | Description |
| :--- | :--- | :--- | :--- |
| **B1 Stolen Image Detection** | OpenAI CLIP (ViT-L/14) + FAISS / NumPy | `openai/clip-vit-large-patch14` | Generates 768-dim embeddings indexed for duplicate detection across listings and Supabase embeddings. |
| **B2 AI-Generated Detection** | SigLIP2 Deepfake Detector | `prithivMLmods/deepfake-detector-model-v1` | Fine-tuned SigLIP2 vision transformer detecting AI-generated, synthetic, and deepfaked imagery. |
| **B3a Style Tier** | OpenAI CLIP (Zero-Shot) | `openai/clip-vit-large-patch14` | Zero-shot visual style categorization (*Luxury, Upscale, Midscale, Budget*). |
| **B3b Aesthetic Score** | BEiT Regression | `cafeai/cafe_aesthetic` | Predicts aesthetic presentation score (1.0–10.0 scale) combined with lighting, color, and amenity scores. |
| **B3c Amenity Completeness** | Ultralytics YOLO11 Large | `yolo11l.pt` | Object detector for room furniture & amenities (`bed`, `tv`, `chair`, `couch`, `dining table`, `toilet`, `sink`, etc.). |

---

## Environment Setup

Do **not** commit `.env` files to git (both `backend/.env` and `frontend/.env` are ignored by `.gitignore`).

1. **Backend (`backend/.env`):** Copy `backend/.env.example` to `backend/.env` and set:
   - `GEMINI_API_KEY` — Google AI Studio key for Module D & E LLM arbitration
   - `MAPBOX_SERVER_TOKEN` — Mapbox token for server-side geocoding & reverse geocoding
   - `SUPABASE_URL` & `SUPABASE_SERVICE_ROLE_KEY` — Supabase project URL and secret/service-role key
   - `FRONTEND_ORIGINS` *(optional)* — Allowed CORS origins
   - `HF_TOKEN` *(optional)* — Hugging Face Hub token
2. **Frontend (`frontend/.env`):** Create `frontend/.env` and set:
   - `VITE_MAPBOX_TOKEN` — Mapbox public token (`pk....`) for the interactive map & Search Box picker

---

## Quick Start & Running Locally

### 1. Start Backend API Service (FastAPI)

```bash
cd backend
pip install -r requirements.txt
python -m uvicorn api.main:app --host 127.0.0.1 --port 8000
```

* API Service: `http://127.0.0.1:8000`
* Interactive OpenAPI Docs: `http://127.0.0.1:8000/docs`

### 2. Start Frontend Web Interface (React + Vite)

```bash
cd frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```

* Web Dashboard: `http://127.0.0.1:5173` (proxies `/api/*` to `http://127.0.0.1:8000`)

### 3. Run Backend Test Suite

```bash
python -m pytest backend/image_analysis/tests/
```
