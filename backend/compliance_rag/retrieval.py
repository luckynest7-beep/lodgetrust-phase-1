import sys
import os
import json
from unittest.mock import MagicMock

mock_grpc = MagicMock()
mock_grpc.__version__ = "1.0.0"
sys.modules["grpc"] = mock_grpc
import chromadb
from chromadb.utils import embedding_functions
from typing import Any, Dict, List, Optional

CHROMA_DB_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "chroma_db")
CHUNKS_JSON_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "chunks.json")
COLLECTION_NAME = "hotel_compliance"

_BUREAUCRATIC_NOISE = (
    "fee payable",
    "rtgs",
    "hotelcloud.nic.in",
    "hotelclould.nic.in",
    "application format",
    "forwarded through post",
    "application for approval",
    "applications for approval",
    "regional director",
    "promoter must file",
    "time share",
    "undertaking",
    "approval of hotels at the project stage",
)

_COLLECTION_CACHE = None


def _get_collection():
    """Return a cached ChromaDB collection instance with SentenceTransformer embeddings."""
    global _COLLECTION_CACHE
    if _COLLECTION_CACHE is None:
        client = chromadb.PersistentClient(path=CHROMA_DB_DIR)
        embedding_function = embedding_functions.SentenceTransformerEmbeddingFunction(
            model_name="all-mpnet-base-v2"
        )
        _COLLECTION_CACHE = client.get_collection(
            name=COLLECTION_NAME,
            embedding_function=embedding_function,
        )
    return _COLLECTION_CACHE


def _is_facility_relevant(text: str) -> bool:
    """Filter out administrative fee/application chunks so facility standards surface first."""
    tl = text.lower()
    return not any(noise in tl for noise in _BUREAUCRATIC_NOISE)


def _clean_excerpt(text: str, max_len: int = 320) -> str:
    """Trim boilerplate prefixes and keep readable regulatory excerpt."""
    cleaned = " ".join(text.split()).strip()
    if len(cleaned) <= max_len:
        return cleaned
    return cleaned[: max_len - 3].rstrip() + "..."


def _load_chunks_json() -> List[Dict[str, Any]]:
    if not os.path.exists(CHUNKS_JSON_PATH):
        return []
    try:
        with open(CHUNKS_JSON_PATH, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return []


def get_criteria_from_chunks_file(star_category: int) -> List[str]:
    """Fallback reader directly from chunks.json when ChromaDB index is unavailable."""
    chunks = _load_chunks_json()
    criteria_list: List[str] = []
    for chunk in chunks:
        if chunk.get("star_category") == star_category:
            doc = chunk.get("text", "")
            lines = [line.strip() for line in doc.split("\n") if line.strip()]
            for line in lines:
                clean_line = line.lstrip("*-•#1234567890. ")
                if clean_line and clean_line not in criteria_list:
                    criteria_list.append(clean_line)
    return criteria_list


def retrieve_hracc_context(
    star_category: int,
    query_text: str,
    top_k: int = 8,
) -> List[Dict[str, Any]]:
    """Semantically retrieve relevant HRACC standards from ChromaDB (with chunks.json fallback).

    Searches across both target star_category chunks and general facility/checklist chunks (star_category=0).
    """
    star_norm = max(1, min(5, star_category or 3))
    hits: List[Dict[str, Any]] = []
    seen_excerpts = set()

    try:
        collection = _get_collection()
        results = collection.query(
            query_texts=[query_text],
            n_results=max(top_k * 6, 40),
        )
        docs = (results.get("documents") or [[]])[0]
        metas = (results.get("metadatas") or [[]])[0]
        dists = (results.get("distances") or [[]])[0]

        ranked: List[Dict[str, Any]] = []
        for idx, doc in enumerate(docs):
            if not doc or not _is_facility_relevant(doc):
                continue
            meta = metas[idx] if idx < len(metas) and metas[idx] else {}
            dist = float(dists[idx]) if idx < len(dists) and dists[idx] is not None else 1.0
            relevance = round(max(0.0, min(1.0, 1.0 / (1.0 + max(0.0, dist)))), 3)
            criteria_type = str(meta.get("criteria_type") or "HRACC Guidelines")
            title = str(meta.get("title") or criteria_type)[:100]
            excerpt = _clean_excerpt(doc)
            if excerpt in seen_excerpts:
                continue
            seen_excerpts.add(excerpt)
            # Prioritize Annexure III facility checklists, room/bathroom/F&B clauses, and exact star matches
            doc_lower = doc.lower()
            is_annexure_iii = "ANNEXURE III" in criteria_type.upper() or "CHECKLIST OF FACILITIES" in doc.upper()
            has_facility_terms = any(
                w in doc_lower
                for w in ("bedding", "bathroom", "toilet", "towel", "tv", "television", "power socket", "dining", "food & beverage", "reception", "air condition", "wifi", "internet")
            )
            priority_bonus = (0.18 if is_annexure_iii else 0.0) + (0.08 if has_facility_terms else 0.0)
            star_bonus = 0.04 if meta.get("star_category") == star_norm else 0.0
            ranked.append({
                "title": "HRACC Annexure III — Facilities & Room Checklist" if is_annexure_iii else title,
                "criteria_type": "ANNEXURE III Checklist" if is_annexure_iii else criteria_type[:80],
                "star_category": int(meta.get("star_category") or 0),
                "excerpt": excerpt,
                "relevance_score": relevance,
                "_rank_score": relevance + priority_bonus + star_bonus,
            })

        ranked.sort(key=lambda item: item["_rank_score"], reverse=True)
        for item in ranked[:top_k]:
            item.pop("_rank_score", None)
            hits.append(item)
    except Exception as e:
        print(f"ChromaDB semantic retrieval notice: {e}, falling back to chunks.json")

    if hits:
        return hits

    # Fallback: keyword-scored retrieval directly from chunks.json
    query_terms = {t.strip(".,;:()[]{}").lower() for t in query_text.split() if len(t) > 2}
    scored_fallback: List[Dict[str, Any]] = []
    for chunk in _load_chunks_json():
        c_star = chunk.get("star_category", 0)
        if c_star not in (star_norm, 0):
            continue
        doc = chunk.get("text", "")
        if not doc or not _is_facility_relevant(doc):
            continue
        doc_lower = doc.lower()
        overlap = sum(1 for term in query_terms if term in doc_lower)
        ct = str(chunk.get("criteria_type") or "HRACC Guidelines")
        if "ANNEXURE III" in ct.upper():
            overlap += 3
        if c_star == star_norm:
            overlap += 1
        if overlap <= 0:
            continue
        excerpt = _clean_excerpt(doc)
        if excerpt in seen_excerpts:
            continue
        seen_excerpts.add(excerpt)
        scored_fallback.append({
            "title": str(chunk.get("title") or ct)[:100],
            "criteria_type": ct[:80],
            "star_category": int(c_star),
            "excerpt": excerpt,
            "relevance_score": round(min(1.0, overlap / max(4, len(query_terms))), 3),
            "_overlap": overlap,
        })

    scored_fallback.sort(key=lambda item: item["_overlap"], reverse=True)
    for item in scored_fallback[:top_k]:
        item.pop("_overlap", None)
        hits.append(item)
    return hits


def get_criteria_for_star(star_category: int) -> List[str]:
    """
    Retrieves criteria chunks for a specific star category.
    Attempts ChromaDB semantic retrieval first, and falls back to chunks.json.
    """
    hits = retrieve_hracc_context(
        star_category=star_category,
        query_text=f"{star_category}-star hotel room bedroom bathroom television wifi air conditioning desk wardrobe kettle dining facilities",
        top_k=12,
    )
    if hits:
        return [h["excerpt"] for h in hits]

    try:
        collection = _get_collection()
        results = collection.get(where={"star_category": star_category})
        criteria_list = []
        if results and results.get("documents"):
            for doc in results["documents"]:
                lines = [line.strip() for line in doc.split("\n") if line.strip()]
                for line in lines:
                    clean_line = line.lstrip("*-•#1234567890. ")
                    if clean_line and clean_line not in criteria_list:
                        criteria_list.append(clean_line)
        if criteria_list:
            return criteria_list
    except Exception as e:
        print(f"ChromaDB retrieval notice: {e}, using local criteria context")

    return get_criteria_from_chunks_file(star_category)
