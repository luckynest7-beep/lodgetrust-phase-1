import React, { useState, useEffect } from 'react';
import { HotelMap, HotelSearchResult } from './HotelMap';
import { getCities, CityInfo, searchGeocodeCandidates, GeocodeCandidate } from '../lib/api';

interface TrustEvaluationFormProps {
  selectedFiles: File[];
  onFilesChange: (files: File[]) => void;
  onSubmit: (formData: any) => void;
  disabled: boolean;
  initialLocation?: string;
  initialDescription?: string;
  initialStars?: number;
  initialPrice?: number | '';
}

export const TrustEvaluationForm: React.FC<TrustEvaluationFormProps> = ({ 
  selectedFiles, 
  onFilesChange, 
  onSubmit, 
  disabled,
  initialLocation,
  initialDescription,
  initialStars,
  initialPrice
}) => {
  const [hotelName, setHotelName] = useState('');
  const [location, setLocation] = useState(initialLocation || 'Chennai');
  const [showMap, setShowMap] = useState(false);
  const [pinnedCoords, setPinnedCoords] = useState<[number, number] | null>(null); // [lng, lat]
  const [geoCandidates, setGeoCandidates] = useState<GeocodeCandidate[]>([]);
  const [geoSearching, setGeoSearching] = useState(false);
  const [geoSearchError, setGeoSearchError] = useState<string | null>(null);
  const [description, setDescription] = useState(initialDescription || '');
  const [price, setPrice] = useState<number | ''>(initialPrice !== undefined ? initialPrice : '');
  const [foodIncluded, setFoodIncluded] = useState(false);
  const [foodDescription, setFoodDescription] = useState('');
  const [stars, setStars] = useState<number>(initialStars || 3);
  const [cities, setCities] = useState<CityInfo[]>([]);

  // Fetch supported cities from backend
  useEffect(() => {
    getCities().then(data => {
      if (data && data.length > 0) setCities(data);
    }).catch(() => {});
  }, []);

  // Sync when initial values change (e.g. user selects a hotel from Phase 2 discovery)
  useEffect(() => {
    if (initialLocation) setLocation(initialLocation);
    if (initialDescription) setDescription(initialDescription);
    if (initialStars) setStars(initialStars);
    if (initialPrice !== undefined) setPrice(initialPrice);
  }, [initialLocation, initialDescription, initialStars, initialPrice]);

  const popularLocations = cities.length > 0
    ? cities.map(c => c.city)
    : ['Chennai', 'Goa', 'Mumbai', 'Delhi NCR', 'Bengaluru', 'Shimla', 'Jaipur', 'Ooty'];

  const getCoordinatesForLocation = (loc: string): [number, number] => {
    const matched = cities.find(c => loc.toLowerCase().includes(c.city.toLowerCase()));
    if (matched && matched.coordinates && Array.isArray(matched.coordinates) && matched.coordinates.length >= 2) {
      return matched.coordinates;
    }
    return [80.2493, 13.0584]; // Default to Chennai center
  };

  const handleSelectHotel = (hotel: HotelSearchResult) => {
    setHotelName((prev) => prev || hotel.name);
    setLocation(hotel.name + ', ' + hotel.address);
    if (hotel.coordinates && hotel.coordinates.length >= 2) {
      setPinnedCoords([hotel.coordinates[0], hotel.coordinates[1]]);
    }
    if (!description) {
      setDescription(`Verified lodging listing for ${hotel.name}.`);
    }
  };

  const handleFindLocationPin = async () => {
    if (!location.trim() && !hotelName.trim()) {
      setGeoSearchError('Enter a hotel name, address, Google Maps link, or coordinates first.');
      return;
    }
    setGeoSearching(true);
    setGeoSearchError(null);
    try {
      const candidates = await searchGeocodeCandidates(location, hotelName, 5);
      setGeoCandidates(candidates);
      if (candidates.length > 0) {
        const top = candidates[0];
        setPinnedCoords([top.longitude, top.latitude]);
        setShowMap(true);
      } else {
        setGeoSearchError('No matching location found. Open the map and click directly on the property.');
        setShowMap(true);
      }
    } catch (err: any) {
      setGeoSearchError(err.message || 'Location search failed');
    } finally {
      setGeoSearching(false);
    }
  };

  const handleSubmit = () => {
    onSubmit({
      hotelName,
      location,
      description,
      price: price === '' ? 0 : price,
      foodIncluded,
      foodDescription,
      stars,
      latitude: pinnedCoords ? pinnedCoords[1] : null,
      longitude: pinnedCoords ? pinnedCoords[0] : null,
    });
  };

  const handleAddFiles = (newFiles: FileList | File[]) => {
    const incoming = Array.from(newFiles).filter(f => f.type.startsWith('image/'));
    if (incoming.length === 0) return;
    
    // Deduplicate against already selected files
    const existingKeys = new Set(selectedFiles.map(f => `${f.name}-${f.size}`));
    const unique = incoming.filter(f => !existingKeys.has(`${f.name}-${f.size}`));
    onFilesChange([...selectedFiles, ...unique]);
  };

  const handleRemoveFile = (index: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const updated = selectedFiles.filter((_, i) => i !== index);
    onFilesChange(updated);
  };

  const handleClearAll = (e: React.MouseEvent) => {
    e.stopPropagation();
    onFilesChange([]);
  };

  const handleFileDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleAddFiles(e.dataTransfer.files);
    }
  };

  return (
    <div className="trust-evaluation-form" style={{ color: '#000000' }}>
      {/* Hotel / Property Name Input */}
      <div className="form-group" style={{ marginBottom: '20px' }}>
        <label className="eyebrow-label" style={{ display: 'block', fontSize: '11.5px', letterSpacing: '0.08em', color: '#000000', fontWeight: 850, marginBottom: '8px' }}>
          HOTEL / PROPERTY NAME
        </label>
        <input
          type="text"
          value={hotelName}
          onChange={(e) => setHotelName(e.target.value)}
          placeholder="e.g. Taj Coromandel, Grand Palace Hotel..."
          disabled={disabled}
          style={{
            width: '100%',
            padding: '12px 16px',
            borderRadius: '12px',
            border: '1.5px solid rgba(255, 255, 255, 0.45)',
            background: 'rgba(255, 255, 255, 0.22)',
            backdropFilter: 'blur(12px)',
            color: '#000000',
            fontSize: '14px',
            fontWeight: 600,
            outline: 'none',
            boxSizing: 'border-box',
          }}
        />
      </div>

      {/* 1. Image Upload Box */}
      <div className="form-group" style={{ marginBottom: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
          <label className="eyebrow-label" style={{ fontSize: '11.5px', letterSpacing: '0.08em', color: '#000000', fontWeight: 850, margin: 0 }}>
            1. ROOM & PROPERTY IMAGES ({selectedFiles.length} {selectedFiles.length === 1 ? 'PHOTO' : 'PHOTOS'})
          </label>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <span style={{ fontSize: '11px', color: '#0071E3', fontWeight: 800, background: 'rgba(0, 113, 227, 0.1)', border: '1px solid rgba(0, 113, 227, 0.25)', padding: '2px 8px', borderRadius: '6px' }}>
              Multi-Image Enabled
            </span>
            {selectedFiles.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                style={{
                  background: 'transparent',
                  color: '#DC2626',
                  border: 'none',
                  fontSize: '11px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  padding: '2px 6px'
                }}
              >
                Clear All
              </button>
            )}
          </div>
        </div>

        {selectedFiles.length === 0 ? (
          <div 
            className="upload-dropzone"
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleFileDrop}
            onClick={() => document.getElementById('file-upload')?.click()}
            style={{ padding: '3.5rem 1.75rem' }}
          >
            <div style={{ 
              width: '54px', 
              height: '54px', 
              borderRadius: '50%', 
              background: 'rgba(0, 113, 227, 0.12)', 
              color: '#0071E3', 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center', 
              margin: '0 auto 14px auto',
              border: '1.5px solid rgba(0, 113, 227, 0.25)' 
            }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>
            </div>
            <p className="dropzone-text" style={{ fontSize: '16.5px', fontWeight: 850, color: '#000000', margin: '0 0 6px 0' }}>
              Drag and drop multiple room photos here, or click to browse
            </p>
            <p className="dropzone-hint" style={{ fontSize: '13.5px', color: '#1E293B', fontWeight: 650, margin: 0 }}>
              Supports multiple PNG, JPG, WEBP • Upload bedrooms, washrooms, amenities & balcony views
            </p>
          </div>
        ) : (
          <div style={{
            background: 'rgba(255, 255, 255, 0.20)',
            backdropFilter: 'blur(16px)',
            border: '1.5px solid rgba(255, 255, 255, 0.42)',
            borderRadius: '16px',
            padding: '18px',
            boxShadow: 'var(--shadow-sm)'
          }}>
            {/* Multi-Image Gallery Grid */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(145px, 1fr))',
              gap: '14px',
              marginBottom: '14px'
            }}>
              {selectedFiles.map((file, idx) => {
                const objectUrl = URL.createObjectURL(file);
                return (
                  <div 
                    key={`${file.name}-${file.size}-${idx}`}
                    style={{
                      position: 'relative',
                      height: '130px',
                      borderRadius: '12px',
                      overflow: 'hidden',
                      background: 'rgba(255, 255, 255, 0.25)',
                      border: '1.5px solid rgba(148, 175, 198, 0.4)',
                      boxShadow: '0 4px 12px rgba(15, 30, 50, 0.08)'
                    }}
                  >
                    <img 
                      src={objectUrl} 
                      alt={file.name} 
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }} 
                    />
                    
                    {/* Badge */}
                    <div style={{
                      position: 'absolute',
                      top: '6px',
                      left: '6px',
                      background: 'rgba(0, 0, 0, 0.8)',
                      backdropFilter: 'blur(8px)',
                      color: '#FFFFFF',
                      fontSize: '10.5px',
                      fontWeight: 800,
                      padding: '2px 7px',
                      borderRadius: '5px'
                    }}>
                      #{idx + 1}
                    </div>

                    {/* Delete button */}
                    <button
                      type="button"
                      onClick={(e) => handleRemoveFile(idx, e)}
                      style={{
                        position: 'absolute',
                        top: '6px',
                        right: '6px',
                        width: '24px',
                        height: '24px',
                        borderRadius: '50%',
                        background: '#DC2626',
                        color: '#FFFFFF',
                        border: '1.5px solid #FFFFFF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        fontSize: '12px',
                        fontWeight: 900,
                        boxShadow: '0 2px 8px rgba(0,0,0,0.3)'
                      }}
                      title="Remove this photo"
                    >
                      ✕
                    </button>

                    {/* Filename caption */}
                    <div style={{
                      position: 'absolute',
                      bottom: 0,
                      insetInline: 0,
                      background: 'linear-gradient(transparent, rgba(0, 0, 0, 0.85))',
                      padding: '8px 6px 4px 6px',
                      fontSize: '10.5px',
                      fontWeight: 700,
                      color: '#FFFFFF',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}>
                      {file.name}
                    </div>
                  </div>
                );
              })}

              {/* Add more button tile in the grid */}
              <div
                onClick={() => document.getElementById('file-upload')?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleFileDrop}
                style={{
                  height: '110px',
                  borderRadius: '12px',
                  border: '2px dashed #0071E3',
                  background: 'rgba(0, 113, 227, 0.08)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  transition: 'all 0.18s ease',
                  padding: '8px',
                  textAlign: 'center'
                }}
              >
                <span style={{ fontSize: '22px', fontWeight: 800, color: '#0071E3', marginBottom: '2px' }}>+</span>
                <span style={{ fontSize: '12px', fontWeight: 800, color: '#0071E3' }}>Add Photos</span>
                <span style={{ fontSize: '10px', fontWeight: 650, color: '#334155', marginTop: '2px' }}>Click or drop</span>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12.5px', fontWeight: 750, color: '#000000', paddingTop: '10px', borderTop: '1px solid rgba(148, 175, 198, 0.3)' }}>
              <span>Total: {selectedFiles.length} images staged for audit</span>
              <button
                type="button"
                onClick={() => document.getElementById('file-upload')?.click()}
                style={{
                  background: '#000000',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '6px 12px',
                  fontSize: '11.5px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.2)'
                }}
              >
                + Browse More
              </button>
            </div>
          </div>
        )}

        {/* Hidden Input with 'multiple' enabled */}
        <input 
          id="file-upload" 
          type="file" 
          multiple
          style={{ display: 'none' }}
          accept="image/png, image/jpeg, image/jpg, image/webp"
          onChange={(e) => {
            if (e.target.files) handleAddFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {/* 2. Location Box + Interactive Map Pin Picker */}
      <div className="form-group" style={{ marginBottom: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
          <label className="eyebrow-label" style={{ fontSize: '11.5px', letterSpacing: '0.08em', color: '#000000', fontWeight: 850, margin: 0 }}>
            2. LOCATION (ADDRESS, GOOGLE MAPS LINK, OR LAT, LNG)
          </label>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            {pinnedCoords && (
              <span style={{ fontSize: '11px', color: '#065F46', fontWeight: 800, background: 'rgba(5, 150, 105, 0.14)', border: '1px solid rgba(5, 150, 105, 0.35)', padding: '2px 8px', borderRadius: '6px' }}>
                Pinned: {pinnedCoords[1].toFixed(5)}, {pinnedCoords[0].toFixed(5)}
              </span>
            )}
            <span style={{ fontSize: '11px', color: '#0071E3', fontWeight: 800, background: 'rgba(0, 113, 227, 0.1)', padding: '2px 8px', borderRadius: '6px' }}>POI + PIN Verified</span>
          </div>
        </div>
        <input 
          type="text"
          placeholder="e.g. Taj Coromandel, Nungambakkam, Chennai (or paste Google Maps URL / 13.0584, 80.2493)"
          value={location}
          onChange={(e) => {
            setLocation(e.target.value);
            if (pinnedCoords) setPinnedCoords(null);
          }}
          disabled={disabled}
        />

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '10px', alignItems: 'center' }}>
          <button
            type="button"
            onClick={handleFindLocationPin}
            disabled={disabled || geoSearching}
            style={{
              background: '#0056b3',
              color: '#ffffff',
              border: 'none',
              borderRadius: '10px',
              padding: '8px 14px',
              fontSize: '12.5px',
              fontWeight: 800,
              cursor: disabled || geoSearching ? 'not-allowed' : 'pointer',
            }}
          >
            {geoSearching ? 'Locating Property...' : 'Find & Preview Pin'}
          </button>

          <button
            type="button"
            onClick={() => setShowMap(!showMap)}
            disabled={disabled}
            style={{
              background: 'rgba(255, 255, 255, 0.28)',
              color: '#000000',
              border: '1.5px solid rgba(255, 255, 255, 0.45)',
              borderRadius: '10px',
              padding: '8px 14px',
              fontSize: '12.5px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            {showMap ? 'Hide Map Picker' : 'Pin Manually on Map'}
          </button>

          {pinnedCoords && (
            <button
              type="button"
              onClick={() => setPinnedCoords(null)}
              style={{
                background: 'transparent',
                color: '#DC2626',
                border: 'none',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Clear Exact Pin
            </button>
          )}
        </div>

        {geoSearchError && (
          <div style={{ marginTop: '8px', fontSize: '12px', fontWeight: 700, color: '#991B1B' }}>
            {geoSearchError}
          </div>
        )}

        {geoCandidates.length > 0 && (
          <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ fontSize: '11px', fontWeight: 800, color: '#334155' }}>
              Select the best match (or click/drag the red pin on the map below):
            </div>
            {geoCandidates.map((cand, idx) => {
              const isSelected = Boolean(
                pinnedCoords &&
                Math.abs(pinnedCoords[1] - cand.latitude) < 1e-4 &&
                Math.abs(pinnedCoords[0] - cand.longitude) < 1e-4
              );
              return (
                <button
                  key={`${cand.source}-${idx}`}
                  type="button"
                  onClick={() => {
                    setPinnedCoords([cand.longitude, cand.latitude]);
                    setShowMap(true);
                  }}
                  style={{
                    textAlign: 'left',
                    padding: '8px 12px',
                    borderRadius: '10px',
                    background: isSelected ? 'rgba(5, 150, 105, 0.16)' : 'rgba(255, 255, 255, 0.25)',
                    border: isSelected ? '1.5px solid #059669' : '1px solid rgba(255, 255, 255, 0.45)',
                    color: '#000000',
                    cursor: 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                    flexWrap: 'wrap',
                  }}
                >
                  <span style={{ fontSize: '12.5px', fontWeight: 750 }}>
                    {cand.matched_address}
                  </span>
                  <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#0056b3' }}>
                    {cand.source} • {cand.precision}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {showMap && (
          <div style={{ marginTop: '12px' }}>
            <div style={{ fontSize: '11.5px', fontWeight: 750, color: '#0F172A', marginBottom: '6px' }}>
              Click anywhere on the map or drag the red pin to set the exact building position.
            </div>
            <HotelMap
              initialCenter={pinnedCoords || getCoordinatesForLocation(location)}
              initialZoom={pinnedCoords ? 15 : 12}
              height="340px"
              pinnedCoordinates={pinnedCoords}
              onPinMove={(coords) => setPinnedCoords(coords)}
              onSelectHotel={handleSelectHotel}
            />
          </div>
        )}
      </div>

      {/* 3. Description Box */}
      <div className="form-group" style={{ marginBottom: '24px' }}>
        <label className="eyebrow-label" style={{ display: 'block', marginBottom: '10px', fontSize: '11.5px', letterSpacing: '0.08em', color: '#000000', fontWeight: 850 }}>
          3. LISTING DESCRIPTION
        </label>
        <textarea 
          rows={5}
          placeholder="e.g. A pristine and well-lit modern hotel room with ocean view, free WiFi, air conditioning, and king bed..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={disabled}
        />
      </div>

      <div style={{ display: 'flex', gap: '20px', marginBottom: '24px', flexWrap: 'wrap' }}>
        {/* 4. Price Input */}
        <div className="form-group" style={{ flex: '1 1 200px' }}>
          <label className="eyebrow-label" style={{ display: 'block', marginBottom: '10px', fontSize: '11.5px', letterSpacing: '0.08em', color: '#000000', fontWeight: 850 }}>
            4. CLAIMED PRICE PER NIGHT (INR)
          </label>
          <input 
            type="number" 
            placeholder="e.g. 5000"
            value={price}
            onChange={(e) => setPrice(Number(e.target.value) || '')}
            disabled={disabled}
          />
        </div>

        {/* Claimed Stars */}
        <div className="form-group" style={{ flex: '1 1 200px' }}>
          <label className="eyebrow-label" style={{ display: 'block', marginBottom: '10px', fontSize: '11.5px', letterSpacing: '0.08em', color: '#000000', fontWeight: 850 }}>
            CLAIMED STARS
          </label>
          <select 
            value={stars}
            onChange={(e) => setStars(Number(e.target.value))}
            disabled={disabled}
          >
            {[1, 2, 3, 4, 5].map(s => <option key={s} value={s}>{s} Stars</option>)}
          </select>
        </div>
      </div>

      {/* 5. Food Included Radio Button (Frosted Glass Card) */}
      <div className="form-group" style={{ 
        marginBottom: '32px', 
        padding: '20px', 
        borderRadius: '16px', 
        backgroundColor: 'rgba(255, 255, 255, 0.22)', 
        backdropFilter: 'blur(16px)',
        border: '1.5px solid rgba(255, 255, 255, 0.45)',
        boxShadow: 'var(--shadow-sm)'
      }}>
        <label className="eyebrow-label" style={{ display: 'block', marginBottom: '14px', fontSize: '11.5px', letterSpacing: '0.08em', color: '#000000', fontWeight: 850 }}>
          5. DINING OPTIONS
        </label>
        <div style={{ display: 'flex', alignItems: 'center', gap: '28px', marginBottom: foodIncluded ? '16px' : '0' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '14px', color: '#000000', fontWeight: 750 }}>
            <input 
              type="radio" 
              name="food" 
              checked={!foodIncluded} 
              onChange={() => setFoodIncluded(false)} 
              disabled={disabled}
              style={{ accentColor: '#000000', width: '18px', height: '18px' }}
            />
            No Food Included
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '14px', color: '#000000', fontWeight: 750 }}>
            <input 
              type="radio" 
              name="food" 
              checked={foodIncluded} 
              onChange={() => setFoodIncluded(true)} 
              disabled={disabled}
              style={{ accentColor: '#000000', width: '18px', height: '18px' }}
            />
            Food Included
          </label>
        </div>

        {/* Conditional Food Description */}
        {foodIncluded && (
          <div style={{ marginTop: '16px', animation: 'fadeIn 0.3s ease' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontSize: '13px', fontWeight: 800, color: '#000000' }}>
              Describe the included food/meal plan:
            </label>
            <textarea 
              rows={2}
              placeholder="e.g. Complimentary continental breakfast buffet..."
              value={foodDescription}
              onChange={(e) => setFoodDescription(e.target.value)}
              disabled={disabled}
            />
          </div>
        )}
      </div>

      {/* Submit Button */}
      <button 
        className="btn-apple-primary"
        style={{ width: '100%', padding: '17px', borderRadius: '14px', fontSize: '16px', fontWeight: 850 }}
        onClick={handleSubmit}
        disabled={disabled || selectedFiles.length === 0}
      >
        {disabled ? 'Evaluating Trust Signals...' : 'Evaluate Listing Trust'}
      </button>
    </div>
  );
};
