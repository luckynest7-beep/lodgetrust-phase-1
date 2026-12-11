import React, { useState } from 'react';
import { ComplianceResult, StandardVerificationItem } from '../lib/api';

interface CompliancePanelProps {
  compliance?: ComplianceResult | null;
}

const getSourceBadgeStyle = (source: string): React.CSSProperties => {
  const s = source.toLowerCase();
  if (s.includes('photo +')) {
    return { background: 'rgba(10, 132, 255, 0.16)', color: '#0056b3', border: '1px solid rgba(10, 132, 255, 0.35)' };
  }
  if (s.includes('photo')) {
    return { background: 'rgba(5, 150, 105, 0.16)', color: '#065F46', border: '1px solid rgba(5, 150, 105, 0.35)' };
  }
  if (s.includes('visual') || s.includes('lighting')) {
    return { background: 'rgba(124, 58, 237, 0.14)', color: '#5B21B6', border: '1px solid rgba(124, 58, 237, 0.3)' };
  }
  return { background: 'rgba(15, 23, 42, 0.08)', color: '#1E293B', border: '1px solid rgba(15, 23, 42, 0.18)' };
};

export const CompliancePanel: React.FC<CompliancePanelProps> = ({ compliance }) => {
  const [showRagClauses, setShowRagClauses] = useState(true);

  if (!compliance) return null;

  const scorePct = Math.round((compliance.compliance_ratio || 0) * 100);
  const isHighCompliance = scorePct >= 70;

  const verifiedItems: StandardVerificationItem[] =
    compliance.verified_standards && compliance.verified_standards.length > 0
      ? compliance.verified_standards.filter((v) => v.status === 'MET')
      : (compliance.met_list || []).map((name) => ({
          standard: name,
          status: 'MET',
          source: 'Verified Standard',
          evidence: '',
        }));

  const missingItems: StandardVerificationItem[] =
    compliance.verified_standards && compliance.verified_standards.length > 0
      ? compliance.verified_standards.filter((v) => v.status !== 'MET')
      : (compliance.missing || []).map((name) => ({
          standard: name,
          status: 'UNCONFIRMED',
          source: 'Unconfirmed',
          evidence: '',
        }));

  const connected = compliance.connected_signals;
  const detectedEntries = connected?.detected_objects ? Object.entries(connected.detected_objects) : [];
  const ragChunks = compliance.rag_chunks || [];

  return (
    <div className="apple-card" style={{ 
      marginTop: '1.75rem', 
      marginBottom: '28px',
      padding: '26px', 
      borderRadius: '24px', 
      backgroundColor: 'rgba(255, 255, 255, 0.20)', 
      backdropFilter: 'blur(20px) saturate(170%)',
      WebkitBackdropFilter: 'blur(20px) saturate(170%)',
      border: '1.5px solid rgba(255, 255, 255, 0.42)',
      boxShadow: 'var(--shadow-glass)'
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <div style={{ fontSize: '11.5px', fontWeight: 850, letterSpacing: '0.09em', color: '#0071E3', marginBottom: '4px' }}>
            MODULE D • MULTIMODAL HRACC RAG COMPLIANCE
          </div>
          <h4 style={{ fontSize: '22px', fontWeight: 850, color: '#000000', margin: 0, letterSpacing: '-0.02em' }}>
            HRACC {compliance.star_claimed}-Star Standard Verification & RAG Output
          </h4>
        </div>
        <div style={{
          background: isHighCompliance ? 'rgba(5, 150, 105, 0.14)' : 'rgba(217, 119, 6, 0.14)',
          color: isHighCompliance ? '#065F46' : '#92400E',
          padding: '7px 16px',
          borderRadius: '12px',
          fontWeight: 850,
          fontSize: '15px',
          border: `1.5px solid ${isHighCompliance ? 'rgba(5, 150, 105, 0.4)' : 'rgba(217, 119, 6, 0.4)'}`,
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          boxShadow: 'var(--shadow-sm)'
        }}>
          <span>{scorePct}%</span>
          <span style={{ fontSize: '12.5px', fontWeight: 750 }}>Adherence</span>
        </div>
      </div>
      
      {compliance.error ? (
        <div style={{ 
          background: 'rgba(220, 38, 38, 0.12)', 
          border: '1.5px solid rgba(220, 38, 38, 0.35)', 
          color: '#991B1B', 
          padding: '14px 18px', 
          borderRadius: '14px', 
          fontSize: '14px',
          fontWeight: 750 
        }}>
          {compliance.error}
        </div>
      ) : (
        <div>
          {/* Progress bar */}
          <div style={{ height: '8px', background: 'rgba(148, 175, 198, 0.3)', borderRadius: '4px', overflow: 'hidden', marginBottom: '18px' }}>
            <div style={{ 
              height: '100%', 
              width: `${scorePct}%`, 
              backgroundColor: isHighCompliance ? '#059669' : '#D97706',
              borderRadius: '4px',
              transition: 'width 0.8s cubic-bezier(0.2, 0.8, 0.2, 1)'
            }} />
          </div>

          {/* Connected Analysis Signals Strip */}
          {connected && (
            <div style={{
              background: 'rgba(255, 255, 255, 0.24)',
              border: '1px solid rgba(255, 255, 255, 0.45)',
              borderRadius: '14px',
              padding: '12px 14px',
              marginBottom: '16px',
            }}>
              <div style={{ fontSize: '11px', fontWeight: 850, letterSpacing: '0.07em', color: '#0F172A', marginBottom: '8px' }}>
                CONNECTED ANALYSIS INPUTS FED TO HRACC RAG
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                <span className="mono-badge badge-outline" style={{ fontSize: '11px' }}>
                  Photo Objects: {detectedEntries.length > 0 ? detectedEntries.map(([k, v]) => `${k} (×${v})`).join(', ') : 'None detected'}
                </span>
                {connected.style_tier && (
                  <span className="mono-badge badge-subtle" style={{ fontSize: '11px' }}>
                    Style: {connected.style_tier}
                  </span>
                )}
                {connected.aesthetic_score != null && (
                  <span className="mono-badge badge-subtle" style={{ fontSize: '11px' }}>
                    Aesthetic: {Number(connected.aesthetic_score).toFixed(1)}/10
                  </span>
                )}
                {connected.lighting_score != null && (
                  <span className="mono-badge badge-subtle" style={{ fontSize: '11px' }}>
                    Lighting: {Number(connected.lighting_score).toFixed(1)}/10 ({connected.exposure_category || 'balanced'})
                  </span>
                )}
                <span className="mono-badge badge-subtle" style={{ fontSize: '11px' }}>
                  Description: {connected.description_used ? 'Connected' : 'None'}
                </span>
                {connected.food_included && (
                  <span className="mono-badge badge-subtle" style={{ fontSize: '11px' }}>
                    Food Service: Included
                  </span>
                )}
                {connected.authenticity_status && (
                  <span className="mono-badge badge-subtle" style={{ fontSize: '11px' }}>
                    {connected.authenticity_status}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* RAG Synthesis & Retrieved Clauses */}
          {(compliance.rag_summary || ragChunks.length > 0) && (
            <div style={{
              background: 'rgba(10, 132, 255, 0.08)',
              border: '1.5px solid rgba(10, 132, 255, 0.25)',
              borderRadius: '16px',
              padding: '16px',
              marginBottom: '18px',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <div style={{ fontSize: '12px', fontWeight: 850, letterSpacing: '0.06em', color: '#0056b3' }}>
                  HRACC RAG AUDIT OUTPUT ({ragChunks.length} RETRIEVED GUIDELINES)
                </div>
                {ragChunks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowRagClauses(!showRagClauses)}
                    style={{
                      background: 'rgba(255, 255, 255, 0.45)',
                      border: '1px solid rgba(10, 132, 255, 0.3)',
                      borderRadius: '8px',
                      padding: '4px 10px',
                      fontSize: '11.5px',
                      fontWeight: 750,
                      color: '#0056b3',
                      cursor: 'pointer',
                    }}
                  >
                    {showRagClauses ? 'Hide RAG Clauses ▲' : 'Show RAG Clauses ▼'}
                  </button>
                )}
              </div>

              {compliance.rag_summary && (
                <p style={{ fontSize: '13.5px', fontWeight: 700, color: '#0F172A', margin: '8px 0 0 0', lineHeight: 1.5 }}>
                  {compliance.rag_summary}
                </p>
              )}

              {showRagClauses && ragChunks.length > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '10px', marginTop: '12px' }}>
                  {ragChunks.map((chunk, idx) => (
                    <div key={idx} style={{
                      background: 'rgba(255, 255, 255, 0.32)',
                      border: '1px solid rgba(255, 255, 255, 0.5)',
                      borderRadius: '12px',
                      padding: '11px 13px',
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '5px' }}>
                        <span style={{ fontSize: '11.5px', fontWeight: 850, color: '#0056b3' }}>
                          {chunk.title}
                        </span>
                        {chunk.relevance_score != null && (
                          <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#0F172A', background: 'rgba(255,255,255,0.55)', padding: '2px 7px', borderRadius: '8px' }}>
                            {Math.round(chunk.relevance_score * 100)}% match
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '10.5px', fontWeight: 750, color: '#475569', marginBottom: '5px' }}>
                        {chunk.criteria_type} {chunk.star_category > 0 ? `• ${chunk.star_category}-Star` : '• Cross-Category'}
                      </div>
                      <div style={{ fontSize: '12px', fontWeight: 600, color: '#0F172A', lineHeight: 1.45 }}>
                        {chunk.excerpt}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Two-column clean grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '18px' }}>
            
            {/* Met standards */}
            <div style={{ 
              background: 'rgba(5, 150, 105, 0.08)', 
              padding: '18px', 
              borderRadius: '16px', 
              border: '1.5px solid rgba(5, 150, 105, 0.25)',
              boxShadow: 'var(--shadow-sm)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <h5 style={{ fontSize: '14.5px', fontWeight: 800, color: '#065F46', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                  Verified Standards
                </h5>
                <span style={{ fontSize: '12.5px', fontWeight: 800, color: '#065F46', background: 'rgba(5, 150, 105, 0.18)', padding: '3px 10px', borderRadius: '10px' }}>
                  {compliance.criteria_met} Met
                </span>
              </div>

              {verifiedItems.length === 0 ? (
                <p style={{ color: '#334155', fontSize: '13.5px', margin: 0, fontWeight: 650, fontStyle: 'italic' }}>No standard amenities detected in photos or description.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {verifiedItems.map((item, idx) => (
                    <div key={idx} style={{ 
                      background: 'rgba(255, 255, 255, 0.24)',
                      backdropFilter: 'blur(10px)',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      border: '1px solid rgba(255, 255, 255, 0.45)',
                      boxShadow: '0 2px 6px rgba(15, 30, 50, 0.04)'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13.5px', fontWeight: 750, color: '#000000' }}>
                          <span style={{ color: '#059669', fontSize: '14px', fontWeight: 900 }}>✓</span>
                          <span>{item.standard}</span>
                        </div>
                        {item.source && (
                          <span style={{
                            ...getSourceBadgeStyle(item.source),
                            fontSize: '10.5px',
                            fontWeight: 800,
                            padding: '2px 8px',
                            borderRadius: '8px',
                          }}>
                            {item.source}
                          </span>
                        )}
                      </div>
                      {item.evidence && (
                        <div style={{ fontSize: '11.5px', fontWeight: 650, color: '#334155', marginTop: '4px', paddingLeft: '22px' }}>
                          {item.evidence}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
            
            {/* Missing standards */}
            <div style={{ 
              background: 'rgba(217, 119, 6, 0.08)', 
              padding: '18px', 
              borderRadius: '16px', 
              border: '1.5px solid rgba(217, 119, 6, 0.25)',
              boxShadow: 'var(--shadow-sm)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <h5 style={{ fontSize: '14.5px', fontWeight: 800, color: '#92400E', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>
                  Not Observed in Photo(s)
                </h5>
                <span style={{ fontSize: '12.5px', fontWeight: 800, color: '#92400E', background: 'rgba(217, 119, 6, 0.18)', padding: '3px 10px', borderRadius: '10px' }}>
                  {missingItems.length} Unconfirmed
                </span>
              </div>
              <p style={{ fontSize: '12.5px', color: '#1E293B', fontWeight: 650, margin: '0 0 12px 0', lineHeight: 1.45 }}>
                Standards not confirmed by photo detections or listing description. Off-camera facilities (e.g. bathroom fittings or central AC) may exist with additional photo coverage.
              </p>

              {missingItems.length === 0 ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px', background: 'rgba(5, 150, 105, 0.15)', borderRadius: '10px', color: '#065F46', fontSize: '13.5px', fontWeight: 800 }}>
                  <span>✓</span>
                  <span>All official {compliance.star_claimed}-Star regulatory standards satisfied!</span>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {missingItems.map((item, idx) => (
                    <div key={idx} style={{ 
                      background: 'rgba(255, 255, 255, 0.22)',
                      backdropFilter: 'blur(10px)',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      border: '1px solid rgba(255, 255, 255, 0.45)',
                      boxShadow: '0 2px 6px rgba(15, 30, 50, 0.04)'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13.5px', fontWeight: 750, color: '#000000' }}>
                        <span style={{ color: '#D97706', fontSize: '14px', fontWeight: 900 }}>•</span>
                        <span>{item.standard}</span>
                      </div>
                      {item.evidence && (
                        <div style={{ fontSize: '11.5px', fontWeight: 600, color: '#475569', marginTop: '3px', paddingLeft: '18px' }}>
                          {item.evidence}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>

          <div style={{ marginTop: '18px', fontSize: '12.5px', color: '#1E293B', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>ℹ️</span>
            <span>RAG audited against official Ministry of Tourism HRACC specifications for {compliance.star_claimed}-Star classification using photo amenity detections, visual quality, and listing claims.</span>
          </div>
        </div>
      )}
    </div>
  );
};
