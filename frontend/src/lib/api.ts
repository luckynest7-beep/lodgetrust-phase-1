/**
 * Strongly typed API client for LodgeTrust Module B backend HTTP API.
 */

const API_BASE = import.meta.env.VITE_API_BASE || '';

export interface StolenResult {
  is_flagged: boolean;
  matched_listing_id: string | null;
  matched_image_id: string | null;
  similarity_score: number;
}

export interface AiDetectorResult {
  label: string;
  confidence: number;
  scores: Record<string, number>;
}

export interface ColorSwatch {
  hex: string;
  rgb: [number, number, number];
  percentage: number;
}

export interface ColorPaletteResult {
  color_harmony_score: number;
  dominant_palette: ColorSwatch[];
  color_temperature: string;
  warm_tone_pct: number;
  cool_tone_pct: number;
  harmony_type: string;
  saturation_level: string;
}

export interface LightingAnalysisResult {
  lighting_score: number;
  exposure_category: string;
  mean_brightness: number;
  contrast: number;
  highlight_clipping_pct: number;
  shadow_clipping_pct: number;
  lighting_atmosphere: string;
  is_balanced: boolean;
}

export interface CompositeWeights {
  vision: number;
  lighting: number;
  color: number;
  amenities: number;
}

export interface CompositeAestheticResult {
  composite_score: number;
  vision_score: number;
  lighting_score: number;
  color_score: number;
  amenity_score: number;
  weights?: CompositeWeights;
}

export interface FeatureVector {
  style_tier: string | null;
  style_confidence: number | null;
  tier_scores?: Record<string, number> | null;
  aesthetic_score: number | null;
  detected_objects: Record<string, number> | null;
  amenity_completeness_score: number | null;
  expected_amenities?: string[] | null;
  matched_amenities?: string[] | null;
  missing_amenities?: string[] | null;
  lighting_analysis?: LightingAnalysisResult | null;
  color_analysis?: ColorPaletteResult | null;
  composite_aesthetic?: CompositeAestheticResult | null;
}


export interface AnalyzeImageResult {
  filename: string;
  b1_stolen: StolenResult | null;
  b2_ai_generated: AiDetectorResult | null;
  b3_feature_vector: FeatureVector | null;
  errors: string[];
}

export interface RagCriterionMatch {
  title: string;
  criteria_type: string;
  star_category: number;
  excerpt: string;
  relevance_score?: number | null;
}

export interface StandardVerificationItem {
  standard: string;
  status: string;
  source: string;
  evidence: string;
}

export interface ConnectedSignalsSnapshot {
  detected_objects?: Record<string, number>;
  matched_amenities?: string[];
  amenity_completeness_score?: number | null;
  style_tier?: string | null;
  aesthetic_score?: number | null;
  lighting_score?: number | null;
  exposure_category?: string | null;
  food_included?: boolean;
  description_used?: boolean;
  authenticity_status?: string | null;
}

export interface ComplianceResult {
  star_claimed: number;
  criteria_total: number;
  criteria_met: number;
  missing: string[];
  met_list: string[];
  compliance_ratio: number;
  rag_summary?: string | null;
  rag_chunks?: RagCriterionMatch[];
  verified_standards?: StandardVerificationItem[];
  connected_signals?: ConnectedSignalsSnapshot | null;
  error?: string | null;
}

export interface LocationPriceResult {
  location: string;
  matched_location?: string;
  star_category: number;
  min_price: number;
  max_price: number;
  currency: string;
  market_tier?: string;
  notes?: string;
  source?: string;
  price_assessment?: string;
  price_assessment_label?: string;
}

export interface AnalyzeListingResponse {
  results: AnalyzeImageResult[];
  aggregated: FeatureVector;
  compliance?: ComplianceResult | null;
  location_price?: LocationPriceResult | null;
  trust_evaluation?: {
    final_trust_percentage: number;
    price_plausibility_score: number;
    description_match_score: number;
    estimated_price?: number;
    analysis_notes?: string;
  } | null;
  map_pin_created?: boolean;
  matched_address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  geocode_error?: string | null;
}


export interface StolenAddResponse {
  status: string;
  listing_id: string;
  image_id: string;
}

export interface StolenResetResponse {
  status: string;
  message: string;
}

export interface ExpectedAmenitiesResponse {
  expected_amenities: string[];
}

export interface GeocodeCandidate {
  name: string;
  latitude: number;
  longitude: number;
  matched_address: string;
  source: string;
  precision: string;
}

export async function searchGeocodeCandidates(
  query: string,
  hotelName: string = '',
  limit: number = 5
): Promise<GeocodeCandidate[]> {
  const params = new URLSearchParams({
    q: query,
    hotel_name: hotelName,
    limit: limit.toString(),
  });
  const response = await fetch(`${API_BASE}/api/geocode/search?${params.toString()}`);
  if (!response.ok) {
    throw new Error('Failed to search location candidates');
  }
  const data = await response.json();
  return data.candidates || [];
}

export async function analyzeImages(
  files: File[], 
  starCategory: number = 3,
  description: string = '',
  price: number = 0,
  foodIncluded: boolean = false,
  foodDescription: string = '',
  location: string = '',
  hotelName: string = '',
  latitude?: number | null,
  longitude?: number | null
): Promise<AnalyzeListingResponse> {
  const formData = new FormData();
  files.forEach((file) => formData.append('files', file));
  formData.append('star_category', starCategory.toString());
  formData.append('location', location);
  formData.append('hotel_name', hotelName);
  formData.append('description', description);
  formData.append('price', price.toString());
  formData.append('food_included', foodIncluded.toString());
  formData.append('food_description', foodDescription);
  if (latitude !== undefined && latitude !== null && longitude !== undefined && longitude !== null) {
    formData.append('latitude', latitude.toString());
    formData.append('longitude', longitude.toString());
  }

  const response = await fetch(`${API_BASE}/api/analyze`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ detail: 'Network error' }));
    throw new Error(errorData.detail || `Server returned error ${response.status}`);
  }

  return response.json();
}

export async function addStolenImage(
  file: File,
  listingId: string,
  imageId: string
): Promise<StolenAddResponse> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('listing_id', listingId);
  formData.append('image_id', imageId);

  const response = await fetch(`${API_BASE}/api/stolen/add`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ detail: 'Failed to add image to index' }));
    throw new Error(errorData.detail || `Server returned error ${response.status}`);
  }

  return response.json();
}

export async function resetStolenIndex(): Promise<StolenResetResponse> {
  const response = await fetch(`${API_BASE}/api/stolen/reset`, {
    method: 'POST',
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ detail: 'Failed to reset index' }));
    throw new Error(errorData.detail || `Server returned error ${response.status}`);
  }

  return response.json();
}

export async function getExpectedAmenities(): Promise<ExpectedAmenitiesResponse> {
  const response = await fetch(`${API_BASE}/api/expected-amenities`);
  if (!response.ok) {
    throw new Error('Failed to fetch expected amenities list');
  }
  return response.json();
}

export async function getLocationPrice(
  location: string,
  starCategory: number = 3,
  price?: number
): Promise<LocationPriceResult> {
  const params = new URLSearchParams({
    location,
    star_category: starCategory.toString(),
  });
  if (price !== undefined && price > 0) {
    params.append('price', price.toString());
  }
  const response = await fetch(`${API_BASE}/api/location-price?${params.toString()}`);
  if (!response.ok) {
    throw new Error('Failed to retrieve location price benchmarks');
  }
  return response.json();
}

// Phase 2: Hotel & Lodge Discovery Types & API Client
export interface HotelListing {
  id: string;
  name: string;
  city: string;
  state: string;
  address: string;
  latitude: number;
  longitude: number;
  coordinates: [number, number]; // [lng, lat]
  accommodation_type: string;
  star_rating: number;
  price_per_night: number;
  amenities: string[];
  has_phase1_analysis: boolean;
  trust_score?: number | null;
  aesthetic_score?: number | null;
  compliance_ratio?: number | null;
  analysis_status: 'VERIFIED' | 'PENDING_AUDIT';
  verified_date?: string | null;
  image_url?: string | null;
}

export interface CityInfo {
  city: string;
  state: string;
  coordinates: [number, number]; // [lng, lat]
  hotel_count: number;
  verified_count: number;
}

export interface HotelListResponse {
  total: number;
  city?: string | null;
  hotels: HotelListing[];
}

export interface HotelFilterOptions {
  city?: string;
  accommodation_type?: string;
  min_stars?: number;
  verified_only?: boolean;
  sort_by?: 'trust_score' | 'price_asc' | 'price_desc' | 'stars_desc';
}

export async function getCities(): Promise<CityInfo[]> {
  const response = await fetch(`${API_BASE}/api/cities`);
  if (!response.ok) {
    throw new Error('Failed to fetch supported cities');
  }
  return response.json();
}

export async function getHotels(options: HotelFilterOptions = {}): Promise<HotelListResponse> {
  const params = new URLSearchParams();
  if (options.city && options.city !== 'All') {
    params.append('city', options.city);
  }
  if (options.accommodation_type && options.accommodation_type !== 'All') {
    params.append('accommodation_type', options.accommodation_type);
  }
  if (options.min_stars && options.min_stars > 0) {
    params.append('min_stars', options.min_stars.toString());
  }
  if (options.verified_only) {
    params.append('verified_only', 'true');
  }
  if (options.sort_by) {
    params.append('sort_by', options.sort_by);
  }

  const response = await fetch(`${API_BASE}/api/hotels?${params.toString()}`);
  if (!response.ok) {
    throw new Error('Failed to fetch hotels');
  }
  return response.json();
}

export async function getStoredAnalysis(analysisId: string): Promise<AnalyzeListingResponse> {
  const response = await fetch(`${API_BASE}/api/analyses/${encodeURIComponent(analysisId)}`);
  if (!response.ok) {
    throw new Error('Failed to fetch stored analysis');
  }
  return response.json();
}


