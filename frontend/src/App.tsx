import React, { useState } from 'react';
import './App.css';
import { AnalyzeResults } from './components/AnalyzeResults';
import { ErrorBanner } from './components/ErrorBanner';
import { TrustEvaluationForm } from './components/TrustEvaluationForm';
import { HotelDiscoveryView } from './components/HotelDiscoveryView';
import { analyzeImages, AnalyzeListingResponse, getStoredAnalysis, HotelListing } from './lib/api';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'home' | 'hotel_discovery' | 'analysis'>('home');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<AnalyzeListingResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [submittedPrice, setSubmittedPrice] = useState<number | undefined>(undefined);
  const [preloadedHotel, setPreloadedHotel] = useState<HotelListing | null>(null);
  const [comparisonHotels, setComparisonHotels] = useState<HotelListing[]>([]);
  const [focusCoordinates, setFocusCoordinates] = useState<[number, number] | null>(null);
  const [isReadOnlyResult, setIsReadOnlyResult] = useState(false);
  const [storedHotelTitle, setStoredHotelTitle] = useState<string | null>(null);

  const handleViewStoredAnalysis = async (hotel: HotelListing) => {
    setError(null);
    setLoading(true);
    setStoredHotelTitle(hotel.address || hotel.name);
    setIsReadOnlyResult(true);
    setActiveTab('analysis');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    try {
      const stored = await getStoredAnalysis(hotel.id);
      setResults(stored);
      setSubmittedPrice(hotel.price_per_night || undefined);
    } catch (err: any) {
      setError(err.message || 'Failed to load stored analysis.');
    } finally {
      setLoading(false);
    }
  };

  const handleCompareListings = (hotels: HotelListing[]) => {
    setComparisonHotels(hotels);
    if (hotels.length > 0) {
      setPreloadedHotel(hotels[0]);
    }
    setActiveTab('analysis');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAnalyze = async (formData?: any) => {
    if (selectedFiles.length === 0) return;

    setLoading(true);
    setError(null);
    setIsReadOnlyResult(false);
    setStoredHotelTitle(null);
    setSubmittedPrice(formData?.price);

    try {
      const data = await analyzeImages(
        selectedFiles, 
        formData?.stars || 3, 
        formData?.description || '', 
        formData?.price || 0,
        formData?.foodIncluded || false,
        formData?.foodDescription || '',
        formData?.location || '',
        formData?.hotelName || '',
        formData?.latitude,
        formData?.longitude
      );
      setResults(data);
    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred during analysis.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-shell">
      {/* Looping Ambient Video Background */}
      <video 
        autoPlay 
        loop 
        muted 
        playsInline 
        className="ambient-bg-video" 
        src="/background.mp4" 
      />
      <div className="glacier-video-overlay" />

      {/* Top Navigation Bar */}
      <nav className="top-nav" style={{ minHeight: '76px', padding: '14px 0', display: 'flex', alignItems: 'center' }}>
        <div className="nav-container" style={{ maxWidth: '100%', width: '100%', padding: '0 24px', display: 'flex', alignItems: 'center', justifyContent: 'flex-start', gap: '24px' }}>
          <div
            className="brand-lockup"
            onClick={() => setActiveTab('home')}
            style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px' }}
          >
            <span className="brand-symbol" style={{ fontSize: '26px' }}>◈</span>
            <span className="brand-name" style={{ fontSize: '24px', fontWeight: 900, letterSpacing: '-0.02em' }}>LodgeTrust</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '20px', marginRight: 'auto' }}>
            {([
              { id: 'home', label: 'Home' },
              { id: 'analysis', label: 'Analysis' },
              { id: 'hotel_discovery', label: 'Discovery' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                style={{
                  background: 'transparent',
                  color: '#000000',
                  border: 'none',
                  borderBottom: activeTab === tab.id ? '2px solid #000000' : '2px solid transparent',
                  padding: '8px 2px',
                  fontSize: '15.5px',
                  fontWeight: activeTab === tab.id ? 850 : 600,
                  opacity: activeTab === tab.id ? 1 : 0.72,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="nav-status">
            <span className="status-indicator-dot" />
            <span className="status-label">Neural Engine Active</span>
          </div>
        </div>
      </nav>

      <div className="app-container">
        {activeTab === 'home' ? (
          <div style={{ maxWidth: '1040px', margin: '0 auto', padding: '24px 0 48px 0' }}>
            <div className="glass-outer-shell" style={{ marginBottom: '28px' }}>
              <div className="apple-card" style={{ padding: '48px 40px', textAlign: 'center' }}>
                <div className="eyebrow-pill" style={{ marginBottom: '16px' }}>
                  MULTIMODAL HOSPITALITY VERIFICATION
                </div>
                <h1 className="hero-title" style={{ marginBottom: '14px' }}>
                  Verify Hotel Listings Before You Book
                </h1>
                <p className="hero-subtitle" style={{ maxWidth: '640px', margin: '0 auto 28px auto' }}>
                  LodgeTrust combines computer vision, FAISS duplicate-image detection, HRACC regulatory RAG, and Gemini trust arbitration to audit lodging listings and pin verified results on the map.
                </p>
                <div style={{ display: 'flex', justifyContent: 'center', gap: '14px', flexWrap: 'wrap' }}>
                  <button
                    onClick={() => setActiveTab('analysis')}
                    style={{
                      background: '#000000',
                      color: '#FFFFFF',
                      border: 'none',
                      borderRadius: '14px',
                      padding: '13px 28px',
                      fontSize: '14.5px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      boxShadow: '0 8px 20px rgba(0, 0, 0, 0.22)',
                    }}
                  >
                    Start Listing Analysis →
                  </button>
                  <button
                    onClick={() => setActiveTab('hotel_discovery')}
                    style={{
                      background: 'rgba(255, 255, 255, 0.35)',
                      color: '#000000',
                      border: '1.5px solid rgba(255, 255, 255, 0.55)',
                      borderRadius: '14px',
                      padding: '13px 28px',
                      fontSize: '14.5px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    Explore Verified Map
                  </button>
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
              <div className="apple-card" style={{ padding: '26px' }}>
                <div className="eyebrow-label" style={{ color: '#0071E3', marginBottom: '8px' }}>MODULE B • VISION</div>
                <h3 style={{ margin: '0 0 8px 0', fontSize: '18px', fontWeight: 850, color: '#000000' }}>
                  Stolen &amp; AI-Image Detection
                </h3>
                <p style={{ margin: 0, fontSize: '13.5px', lineHeight: 1.6, color: '#1E293B', fontWeight: 600 }}>
                  Checks every room photo against Supabase-backed CLIP/FAISS embeddings, detects synthetic deepfakes, and scores aesthetics &amp; YOLO amenities.
                </p>
              </div>

              <div className="apple-card" style={{ padding: '26px' }}>
                <div className="eyebrow-label" style={{ color: '#059669', marginBottom: '8px' }}>MODULE D • RAG</div>
                <h3 style={{ margin: '0 0 8px 0', fontSize: '18px', fontWeight: 850, color: '#000000' }}>
                  HRACC &amp; South India Pricing
                </h3>
                <p style={{ margin: 0, fontSize: '13.5px', lineHeight: 1.6, color: '#1E293B', fontWeight: 600 }}>
                  Audits claimed star ratings against HRACC standards and benchmarks nightly tariffs across South India and major Indian markets.
                </p>
              </div>

              <div className="apple-card" style={{ padding: '26px' }}>
                <div className="eyebrow-label" style={{ color: '#D97706', marginBottom: '8px' }}>MODULE E • DISCOVERY</div>
                <h3 style={{ margin: '0 0 8px 0', fontSize: '18px', fontWeight: 850, color: '#000000' }}>
                  Persistent Map &amp; Read-Only Audits
                </h3>
                <p style={{ margin: 0, fontSize: '13.5px', lineHeight: 1.6, color: '#1E293B', fontWeight: 600 }}>
                  Geocodes analyzed properties into Supabase and plots them on the Discovery map for instant read-only inspection.
                </p>
              </div>
            </div>
          </div>
        ) : activeTab === 'hotel_discovery' ? (
          <HotelDiscoveryView 
            onAuditListing={(hotel) => {
              setIsReadOnlyResult(false);
              setPreloadedHotel(hotel);
              setComparisonHotels([hotel]);
              setActiveTab('analysis');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onCompareListings={handleCompareListings}
            onViewStoredAnalysis={handleViewStoredAnalysis}
            focusCoordinates={focusCoordinates}
          />
        ) : (
          <>
            {/* Multi-Hotel Comparison Bar in Image Analysis */}
            {comparisonHotels.length > 1 && (
              <div className="glass-outer-shell mb-4" style={{ marginBottom: '24px' }}>
                <div className="apple-card" style={{ 
                  padding: '18px 22px', 
                  background: 'rgba(255, 255, 255, 0.24)', 
                  border: '1.5px solid rgba(0, 113, 227, 0.35)',
                  backdropFilter: 'blur(20px)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '12px'
                }}>
                  <div>
                    <div style={{ fontSize: '11px', fontWeight: 850, color: '#0071E3', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                      Comparing {comparisonHotels.length} Properties in Multi-Listing Analysis
                    </div>
                    <div style={{ fontSize: '14px', fontWeight: 800, color: '#000000', marginTop: '2px' }}>
                      Click a property to populate its parameters for visual audit & compliance verification:
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                    {comparisonHotels.map(h => {
                      const isSelected = preloadedHotel?.id === h.id;
                      return (
                        <button
                          key={h.id}
                          onClick={() => setPreloadedHotel(h)}
                          style={{
                            background: isSelected ? '#000000' : 'rgba(255, 255, 255, 0.28)',
                            color: isSelected ? '#FFFFFF' : '#000000',
                            border: isSelected ? '1.5px solid #000000' : '1px solid rgba(255, 255, 255, 0.45)',
                            borderRadius: '12px',
                            padding: '8px 16px',
                            fontSize: '13px',
                            fontWeight: 800,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            boxShadow: isSelected ? '0 4px 14px rgba(0,0,0,0.3)' : 'var(--shadow-sm)',
                            transition: 'all 0.18s ease'
                          }}
                        >
                          {isSelected && <span>✓ </span>}
                          <span>{h.name}</span>
                          {h.price_per_night > 0 && <span style={{ opacity: 0.9 }}>(₹{h.price_per_night.toLocaleString()})</span>}
                        </button>
                      );
                    })}
                    <button
                      onClick={() => setComparisonHotels([])}
                      style={{
                        background: 'transparent',
                        color: '#334155',
                        border: 'none',
                        fontSize: '13px',
                        fontWeight: 750,
                        cursor: 'pointer',
                        padding: '6px 10px'
                      }}
                      title="Dismiss comparison bar"
                    >
                      ✕ Dismiss
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Header Hero */}
            {isReadOnlyResult ? (
              <div className="glass-outer-shell" style={{ marginBottom: '24px' }}>
                <div className="apple-card" style={{
                  padding: '20px 24px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '12px',
                }}>
                  <div>
                    <div style={{ fontSize: '11px', fontWeight: 850, color: '#0071E3', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                      READ-ONLY STORED ANALYSIS
                    </div>
                    <h2 style={{ margin: '4px 0 0 0', fontSize: '20px', fontWeight: 850, color: '#000000' }}>
                      {storedHotelTitle || 'Stored Property Audit'}
                    </h2>
                  </div>
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <button
                      onClick={() => {
                        setActiveTab('hotel_discovery');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      style={{
                        background: 'rgba(255, 255, 255, 0.35)',
                        color: '#000000',
                        border: '1px solid rgba(255, 255, 255, 0.5)',
                        borderRadius: '10px',
                        padding: '8px 16px',
                        fontSize: '13px',
                        fontWeight: 750,
                        cursor: 'pointer',
                      }}
                    >
                      ← Back to Map
                    </button>
                    <button
                      onClick={() => {
                        setIsReadOnlyResult(false);
                        setStoredHotelTitle(null);
                        setResults(null);
                      }}
                      style={{
                        background: '#000000',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '10px',
                        padding: '8px 16px',
                        fontSize: '13px',
                        fontWeight: 750,
                        cursor: 'pointer',
                      }}
                    >
                      + New Analysis
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <header className="hero-header">
                <div className="eyebrow-pill">GLACIER MULTIMODAL INTELLIGENCE</div>
                <h1 className="hero-title">Visual Quality & Listing Verification</h1>
                <p className="hero-subtitle">
                  Autonomous multi-signal verification evaluating fine-tuned aesthetic scores, natural lighting geometry, color harmony palettes, and YOLO amenity completeness.
                </p>
              </header>
            )}

            {/* Main Processing Area */}
            <main className="main-panel">
              {error && <ErrorBanner message={error} onClose={() => setError(null)} />}

              <div style={{ display: 'flex', gap: '32px', alignItems: 'stretch', width: '100%', flexWrap: 'wrap' }}>
                
                {/* LEFT COLUMN: INPUT ASSETS (Hidden in Read-Only mode) */}
                {!isReadOnlyResult && (
                <div style={{ flex: '1 1 540px', minWidth: '420px', display: 'flex', flexDirection: 'column' }}>
                  <div className="glass-outer-shell input-glass-panel">
                    <div className="apple-card" style={{ height: '100%', display: 'flex', flexDirection: 'column', padding: '28px' }}>
                      <div className="card-header-clean">
                        <div>
                          <div className="eyebrow-label">INPUT ASSETS</div>
                          <h3 className="section-title">Upload Room & Property Photos</h3>
                        </div>
                        <span style={{
                          background: 'rgba(0, 113, 227, 0.1)',
                          color: '#0071E3',
                          border: '1px solid rgba(0, 113, 227, 0.25)',
                          padding: '4px 10px',
                          borderRadius: '8px',
                          fontSize: '12px',
                          fontWeight: 800,
                          fontFamily: 'var(--font-mono)'
                        }}>
                          {selectedFiles.length} {selectedFiles.length === 1 ? 'file' : 'files'} staged
                        </span>
                      </div>

                      <TrustEvaluationForm
                        selectedFiles={selectedFiles}
                        onFilesChange={setSelectedFiles}
                        onSubmit={handleAnalyze}
                        disabled={loading}
                        initialLocation={preloadedHotel ? `${preloadedHotel.name}, ${preloadedHotel.address}` : 'Chennai'}
                        initialDescription={preloadedHotel ? `Verified lodging listing for ${preloadedHotel.name} in ${preloadedHotel.city}.` : undefined}
                        initialStars={preloadedHotel?.star_rating || 3}
                        initialPrice={preloadedHotel && preloadedHotel.price_per_night > 0 ? preloadedHotel.price_per_night : ''}
                      />
                    </div>
                  </div>
                </div>
                )}

                {/* RIGHT COLUMN: OUTPUT (Glassmorphism Outer Shell + Inner Card) */}
                <div style={{ flex: '1 1 540px', minWidth: '420px', display: 'flex', flexDirection: 'column' }}>
                  <div className="glass-outer-shell output-glass-panel">
                    {loading && (
                      <div className="apple-card loading-card" style={{ flex: 1, minHeight: '520px', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', textAlign: 'center', padding: '48px 32px' }}>
                        <div className="apple-spinner" style={{ marginBottom: '24px' }} />
                        <h3 className="loading-title" style={{ fontSize: '22px', fontWeight: 850, color: '#000000', marginBottom: '10px' }}>
                          Synthesizing Multimodal Signals
                        </h3>
                        <p className="loading-desc" style={{ color: '#1E293B', fontSize: '14.5px', fontWeight: 600, maxWidth: '460px', lineHeight: 1.65 }}>
                          Executing vision aesthetic scoring, YOLO amenity identification, regulatory RAG verification, and LLM pricing analysis...
                        </p>
                      </div>
                    )}

                    {results && !loading && (
                      <div className="apple-card" style={{ flex: 1, height: '100%', display: 'flex', flexDirection: 'column', padding: '32px', boxSizing: 'border-box' }}>
                        {/* Header Row */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                          <div className="eyebrow-label" style={{ margin: 0, color: '#0071E3', fontWeight: 850, letterSpacing: '0.1em' }}>
                            TRUST EVALUATION AUDIT
                          </div>
                          <div style={{ 
                            display: 'flex', 
                            alignItems: 'center', 
                            gap: '6px', 
                            background: 'rgba(5, 150, 105, 0.14)', 
                            border: '1.5px solid rgba(5, 150, 105, 0.4)',
                            padding: '5px 12px', 
                            borderRadius: '12px',
                            fontSize: '12.5px', 
                            color: '#065F46', 
                            fontWeight: 800
                          }}>
                            <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#059669' }} />
                            Audit Complete
                          </div>
                        </div>
                        
                        {results.trust_evaluation ? (
                          <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
                            {/* Hero Trust Score Metric */}
                            <div style={{ display: 'flex', alignItems: 'baseline', gap: '18px', marginBottom: '8px' }}>
                              <div style={{ 
                                fontSize: '80px', 
                                fontWeight: 900, 
                                letterSpacing: '-0.04em', 
                                color: results.trust_evaluation.final_trust_percentage >= 70 ? '#059669' : results.trust_evaluation.final_trust_percentage >= 50 ? '#D97706' : '#DC2626', 
                                lineHeight: 1 
                              }}>
                                {results.trust_evaluation.final_trust_percentage}%
                              </div>
                              <div>
                                <div style={{ fontSize: '24px', fontWeight: 850, color: '#000000', letterSpacing: '-0.02em' }}>
                                  {results.trust_evaluation.final_trust_percentage >= 70 ? 'High Confidence Listing' : results.trust_evaluation.final_trust_percentage >= 50 ? 'Moderate Confidence' : 'Suspicious Listing Discrepancy'}
                                </div>
                                <div style={{ fontSize: '14px', color: '#1E293B', fontWeight: 650, marginTop: '3px' }}>
                                  Multimodal verification weighted across pricing, visual claims & regulations
                                </div>
                              </div>
                            </div>

                            {/* Score Breakdown Progress Bars */}
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '14px', margin: '22px 0' }}>
                              <div style={{ background: 'rgba(255, 255, 255, 0.20)', backdropFilter: 'blur(12px)', padding: '16px 18px', borderRadius: '14px', border: '1px solid rgba(255, 255, 255, 0.40)', boxShadow: 'var(--shadow-sm)' }}>
                                <div style={{ fontSize: '12px', fontWeight: 750, color: '#000000', marginBottom: '6px' }}>Price Plausibility</div>
                                <div style={{ fontSize: '22px', fontWeight: 850, color: '#059669' }}>
                                  {Math.round((results.trust_evaluation.price_plausibility_score || 0) * 100)}%
                                </div>
                              </div>
                              <div style={{ background: 'rgba(255, 255, 255, 0.20)', backdropFilter: 'blur(12px)', padding: '16px 18px', borderRadius: '14px', border: '1px solid rgba(255, 255, 255, 0.40)', boxShadow: 'var(--shadow-sm)' }}>
                                <div style={{ fontSize: '12px', fontWeight: 750, color: '#000000', marginBottom: '6px' }}>Visual Match</div>
                                <div style={{ fontSize: '22px', fontWeight: 850, color: '#0071E3' }}>
                                  {Math.round((results.trust_evaluation.description_match_score || 0) * 100)}%
                                </div>
                              </div>
                              <div style={{ background: 'rgba(255, 255, 255, 0.20)', backdropFilter: 'blur(12px)', padding: '16px 18px', borderRadius: '14px', border: '1px solid rgba(255, 255, 255, 0.40)', boxShadow: 'var(--shadow-sm)' }}>
                                <div style={{ fontSize: '12px', fontWeight: 750, color: '#000000', marginBottom: '6px' }}>Regulatory Met</div>
                                <div style={{ fontSize: '22px', fontWeight: 850, color: '#D97706' }}>
                                  {Math.round((results.compliance?.compliance_ratio || 0) * 100)}%
                                </div>
                              </div>
                            </div>

                            {/* Quick 4-Tile Intelligence Summary */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '24px' }}>
                              <div style={{ background: 'rgba(255, 255, 255, 0.20)', backdropFilter: 'blur(12px)', padding: '16px 18px', borderRadius: '14px', border: '1px solid rgba(255, 255, 255, 0.40)', boxShadow: 'var(--shadow-sm)' }}>
                                <div style={{ fontSize: '11px', fontWeight: 800, color: '#000000', textTransform: 'uppercase', letterSpacing: '0.06em' }}>AI FAIR PRICE ESTIMATE</div>
                                <div style={{ fontSize: '16px', fontWeight: 800, color: '#000000', marginTop: '4px' }}>
                                  ₹{(results.trust_evaluation.estimated_price || 0).toLocaleString()} <span style={{ fontSize: '12.5px', color: '#334155', fontWeight: 600 }}>vs claimed ₹{(submittedPrice || 0).toLocaleString()}</span>
                                </div>
                              </div>

                              <div style={{ background: 'rgba(255, 255, 255, 0.20)', backdropFilter: 'blur(12px)', padding: '16px 18px', borderRadius: '14px', border: '1px solid rgba(255, 255, 255, 0.40)', boxShadow: 'var(--shadow-sm)' }}>
                                <div style={{ fontSize: '11px', fontWeight: 800, color: '#0071E3', textTransform: 'uppercase', letterSpacing: '0.06em' }}>REGIONAL BENCHMARK</div>
                                <div style={{ fontSize: '16px', fontWeight: 800, color: '#000000', marginTop: '4px' }}>
                                  {results.location_price ? `₹${results.location_price.min_price.toLocaleString()} – ₹${results.location_price.max_price.toLocaleString()}` : 'National Avg'}
                                </div>
                              </div>

                              <div style={{ background: 'rgba(255, 255, 255, 0.20)', backdropFilter: 'blur(12px)', padding: '16px 18px', borderRadius: '14px', border: '1px solid rgba(255, 255, 255, 0.40)', boxShadow: 'var(--shadow-sm)' }}>
                                <div style={{ fontSize: '11px', fontWeight: 800, color: '#000000', textTransform: 'uppercase', letterSpacing: '0.06em' }}>VISUAL AESTHETIC TIER</div>
                                <div style={{ fontSize: '16px', fontWeight: 800, color: '#000000', marginTop: '4px' }}>
                                  {results.aggregated.style_tier || 'Standard'} • {results.aggregated.aesthetic_score?.toFixed(1) || '0'}/10 Score
                                </div>
                              </div>

                              <div style={{ background: 'rgba(255, 255, 255, 0.20)', backdropFilter: 'blur(12px)', padding: '16px 18px', borderRadius: '14px', border: '1px solid rgba(255, 255, 255, 0.40)', boxShadow: 'var(--shadow-sm)' }}>
                                <div style={{ fontSize: '11px', fontWeight: 800, color: '#000000', textTransform: 'uppercase', letterSpacing: '0.06em' }}>REGULATORY STANDARDS</div>
                                <div style={{ fontSize: '16px', fontWeight: 800, color: '#000000', marginTop: '4px' }}>
                                  {results.compliance?.criteria_met || 0} of {results.compliance?.criteria_total || 0} Standards Met
                                </div>
                              </div>
                            </div>
                            
                            {/* LLM Strategic Analysis Callout Box (Expanded Presence) */}
                            <div style={{ 
                              flex: 1, 
                              display: 'flex', 
                              flexDirection: 'column', 
                              background: 'rgba(0, 113, 227, 0.10)', 
                              backdropFilter: 'blur(16px)',
                              border: '1.5px solid rgba(0, 113, 227, 0.35)', 
                              borderLeft: '6px solid #0071E3', 
                              padding: '26px 28px', 
                              borderRadius: '0 18px 18px 0',
                              minHeight: '220px',
                              boxShadow: 'var(--shadow-sm)'
                            }}>
                              <div style={{ fontSize: '12px', fontWeight: 850, color: '#0071E3', marginBottom: '10px', letterSpacing: '0.09em', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span>LLM STRATEGIC AUDIT VERDICT</span>
                              </div>
                              <p style={{ margin: 0, fontSize: '16px', color: '#000000', fontWeight: 700, lineHeight: 1.75, overflowY: 'auto', flex: 1 }}>
                                {results.trust_evaluation.analysis_notes}
                              </p>
                            </div>
                          </div>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'space-between' }}>
                            <div>
                              <div style={{ fontSize: '72px', fontWeight: 900, letterSpacing: '-0.04em', color: '#059669', marginBottom: '8px', lineHeight: 1 }}>
                                {results.compliance?.compliance_ratio !== undefined ? Math.round(results.compliance.compliance_ratio * 100) + '%' : 'Pending%'}
                              </div>
                              <h3 style={{ fontSize: '22px', fontWeight: 850, color: '#000000', marginBottom: '18px' }}>
                                {results.compliance?.compliance_ratio !== undefined && results.compliance.compliance_ratio >= 0.7 ? 'High Compliance Adherence' : 'Review Recommended'}
                              </h3>
                              
                              <div style={{ background: 'rgba(255, 255, 255, 0.20)', backdropFilter: 'blur(12px)', padding: '20px', borderRadius: '14px', border: '1px solid rgba(255, 255, 255, 0.40)', boxShadow: 'var(--shadow-sm)', marginBottom: '18px' }}>
                                <p style={{ margin: '0 0 10px 0', fontSize: '14.5px', color: '#000000', fontWeight: 700 }}><strong>Vision Aesthetics:</strong> {results.aggregated.style_tier || 'Standard'} Tier • {results.aggregated.aesthetic_score?.toFixed(1)}/10 Aesthetic Score</p>
                                {results.location_price && (
                                  <p style={{ margin: '0 0 10px 0', fontSize: '14.5px', color: '#0071E3', fontWeight: 750 }}><strong>RAG Regional Benchmark ({results.location_price.location}):</strong> Expected ₹{results.location_price.min_price.toLocaleString()} – ₹{results.location_price.max_price.toLocaleString()} / night</p>
                                )}
                                <p style={{ margin: 0, fontSize: '14.5px', color: '#000000', fontWeight: 700 }}><strong>Compliance Standards:</strong> {results.compliance?.criteria_met || 0} of {results.compliance?.criteria_total || 0} required amenities verified for {results.compliance?.star_claimed || 3} stars.</p>
                              </div>
                            </div>

                            <div style={{ background: 'rgba(255, 255, 255, 0.20)', backdropFilter: 'blur(12px)', padding: '16px', borderRadius: '12px', border: '1px solid rgba(255, 255, 255, 0.40)', color: '#000000', fontWeight: 700, fontSize: '13.5px' }}>
                              Provide description and price in the left form to activate LLM tariff arbitration.
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {!results && !loading && !error && (
                      <div className="apple-card" style={{ flex: 1, minHeight: '520px', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', border: '2px dashed rgba(0, 113, 227, 0.35)', padding: '48px 32px' }}>
                        <div style={{ 
                          width: '64px', 
                          height: '64px', 
                          borderRadius: '50%', 
                          background: 'rgba(0, 113, 227, 0.12)', 
                          border: '1.5px solid rgba(0, 113, 227, 0.3)', 
                          display: 'flex', 
                          alignItems: 'center', 
                          justifyContent: 'center', 
                          fontSize: '24px', 
                          color: '#0071E3', 
                          marginBottom: '20px',
                          boxShadow: '0 8px 24px rgba(0, 113, 227, 0.15)'
                        }}>
                          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>
                        </div>
                        <h3 style={{ fontSize: '22px', fontWeight: 850, color: '#000000', marginBottom: '10px' }}>
                          Multimodal Trust Evaluator
                        </h3>
                        <p style={{ color: '#1E293B', fontSize: '14.5px', fontWeight: 650, maxWidth: '380px', lineHeight: 1.6, marginBottom: '26px' }}>
                          Upload room photos and fill property claims on the left to execute automated visual, regulatory, and pricing verification.
                        </p>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: '100%', maxWidth: '340px' }}>
                          <div style={{ background: 'rgba(255, 255, 255, 0.22)', backdropFilter: 'blur(10px)', border: '1px solid rgba(255, 255, 255, 0.40)', padding: '10px 14px', borderRadius: '10px', fontSize: '13px', fontWeight: 750, color: '#000000', textAlign: 'left', display: 'flex', alignItems: 'center', gap: '10px', boxShadow: 'var(--shadow-sm)' }}>
                            <span style={{ color: '#059669', fontSize: '16px' }}>✓</span>
                            <span>Computer Vision & YOLO Amenities</span>
                          </div>
                          <div style={{ background: 'rgba(255, 255, 255, 0.22)', backdropFilter: 'blur(10px)', border: '1px solid rgba(255, 255, 255, 0.40)', padding: '10px 14px', borderRadius: '10px', fontSize: '13px', fontWeight: 750, color: '#000000', textAlign: 'left', display: 'flex', alignItems: 'center', gap: '10px', boxShadow: 'var(--shadow-sm)' }}>
                            <span style={{ color: '#0071E3', fontSize: '16px' }}>✓</span>
                            <span>ChromaDB HRACC Compliance RAG</span>
                          </div>
                          <div style={{ background: 'rgba(255, 255, 255, 0.22)', backdropFilter: 'blur(10px)', border: '1px solid rgba(255, 255, 255, 0.40)', padding: '10px 14px', borderRadius: '10px', fontSize: '13px', fontWeight: 750, color: '#000000', textAlign: 'left', display: 'flex', alignItems: 'center', gap: '10px', boxShadow: 'var(--shadow-sm)' }}>
                            <span style={{ color: '#D97706', fontSize: '16px' }}>✓</span>
                            <span>Gemini LLM Tariff & Claim Analysis</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

              </div>

              {/* Geocode Map Pin Confirmation Banner */}
              {results && !loading && !isReadOnlyResult && (results.map_pin_created || results.geocode_error) && (
                <div className="glass-outer-shell" style={{ marginBottom: '20px' }}>
                  <div className="apple-card" style={{
                    padding: '14px 20px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    flexWrap: 'wrap',
                  }}>
                    {results.map_pin_created ? (
                      <>
                        <span style={{ fontSize: '13.5px', fontWeight: 600, color: '#15803d' }}>
                          Pinned on the map at: {results.matched_address}
                        </span>
                        {results.longitude != null && results.latitude != null && (
                          <button
                            onClick={() => {
                              setFocusCoordinates([results.longitude!, results.latitude!]);
                              setActiveTab('hotel_discovery');
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            style={{
                              background: '#0a84ff',
                              color: '#ffffff',
                              border: 'none',
                              borderRadius: '8px',
                              padding: '6px 14px',
                              fontSize: '12px',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            View on map
                          </button>
                        )}
                      </>
                    ) : (
                      <span style={{ fontSize: '13px', fontWeight: 500, color: '#b45309' }}>
                        Could not place this on the map ({results.geocode_error})
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Results View - Full Breakdown Below */}
              {results && !loading && <AnalyzeResults data={results} claimedPrice={submittedPrice} readOnly={isReadOnlyResult} />}
            </main>
          </>
        )}
      </div>

      {/* Footer */}
      <footer className="app-footer">
        <div className="footer-content">
          <span>LodgeTrust Core Architecture • Hotel & Vacation Rental Listing Verification</span>
          <span className="font-mono text-xs" style={{ color: '#000000', fontWeight: 800 }}>v2.0.0-glacier-gray</span>
        </div>
      </footer>
    </div>
  );
};

export default App;
