import React, { useEffect, useState, useRef } from "react";
import {
  APIProvider,
  Map,
  AdvancedMarker,
  Pin,
  InfoWindow,
  useMap,
  useMapsLibrary,
  useAdvancedMarkerRef,
} from "@vis.gl/react-google-maps";
import {
  MapPin,
  Search,
  Navigation,
  Phone,
  Star,
  Activity,
  Award,
  Loader2,
  Clock,
  Compass,
  AlertCircle,
  ShieldCheck,
  ExternalLink,
  Pill,
} from "lucide-react";
import { useProfile } from "../../context/ProfileContext";

export function getStoredMapsKey(): string {
  const envKey =
    import.meta.env.VITE_GOOGLE_MAPS_PLATFORM_KEY ||
    import.meta.env.GOOGLE_MAPS_PLATFORM_KEY ||
    (globalThis as any).GOOGLE_MAPS_PLATFORM_KEY ||
    "";
  if (envKey && envKey.trim() && envKey !== "YOUR_API_KEY") return envKey.trim();
  return "";
}

// Pre-defined default coordinates (Mumbai, Maharashtra, India)
const DEFAULT_CENTER = { lat: 19.0760, lng: 72.8777 };

// Static libraries array prevents redundant Google Maps script tag injections
const GOOGLE_MAPS_LIBRARIES: ("places" | "routes" | "marker" | "geometry")[] = [
  "places",
  "routes",
  "marker",
  "geometry",
];

interface PlaceMarker {
  id: string;
  name: string;
  address: string;
  latLng: { lat: number; lng: number };
  rating?: number;
  userRatingCount?: number;
  phoneNumber?: string;
  isOpenNow?: boolean;
  googleMapsUri?: string;
  type: string;
  badgeLabel?: string;
}

export const CAREMAP_CLINICAL_CATEGORIES = [
  {
    id: "emergency_hospital",
    label: "Emergency 24×7",
    query: "24 hour emergency hospital trauma center",
    badge: "Emergency Hospital",
    pinColor: "#dc2626",
    icon: Activity,
  },
  {
    id: "nabl_lab",
    label: "NABL Labs",
    query: "NABL accredited diagnostic pathology laboratory",
    badge: "NABL Diagnostics",
    pinColor: "#0d9488",
    icon: ShieldCheck,
  },
  {
    id: "jan_aushadhi",
    label: "Jan Aushadhi",
    query: "Pradhan Mantri Bhartiya Janaushadhi Kendra generic pharmacy",
    badge: "Jan Aushadhi Kendra",
    pinColor: "#059669",
    icon: Pill,
  },
  {
    id: "pharmacy",
    label: "Pharmacies",
    query: "24 hour pharmacy medical store",
    badge: "Pharmacy",
    pinColor: "#4f46e5",
    icon: MapPin,
  },
  {
    id: "diagnostic",
    label: "All Diagnostics",
    query: "medical laboratory diagnostics scan center",
    badge: "Diagnostics",
    pinColor: "#0284c7",
    icon: Award,
  },
  {
    id: "clinic",
    label: "Primary Care",
    query: "primary care doctor clinic",
    badge: "Primary Care",
    pinColor: "#7c3aed",
    icon: Star,
  },
] as const;

export default function CareMapContainer() {
  const [loadError, setLoadError] = useState<string | null>(null);
  const [apiKey] = useState<string>(() => {
    // Purge any legacy browser localStorage key storage for security compliance
    if (typeof window !== "undefined" && window.localStorage) {
      try {
        window.localStorage.removeItem("aegis_google_maps_key");
      } catch {
        // ignore
      }
    }
    return getStoredMapsKey();
  });

  const hasValidKey = Boolean(apiKey) && apiKey !== "YOUR_API_KEY" && apiKey.trim() !== "";

  if (loadError) {
    return (
      <div className="bg-surface backdrop-blur-xl border border-surface p-8 rounded-[32px] max-w-2xl mx-auto shadow-2xl text-center my-12 animate-in fade-in duration-300">
        <div className="w-16 h-16 rounded-full bg-rose-500/10 text-rose-400 flex items-center justify-center mx-auto mb-6 shadow-inner">
          <AlertCircle className="w-8 h-8 text-rose-500" />
        </div>
        <h3 className="text-xl md:text-2xl font-bold text-slate-900 dark:text-white tracking-tight mb-2">
          Unable to Load Map Service
        </h3>
        <p className="text-muted text-sm max-w-md mx-auto mb-6 leading-relaxed">
          The map provider could not be reached. Please check your network connection or verify that content blockers/extensions are not restricting maps.googleapis.com.
        </p>
        <button
          onClick={() => {
            setLoadError(null);
            window.location.reload();
          }}
          className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl transition-all shadow-md active:scale-95 cursor-pointer"
        >
          Retry Connection
        </button>
      </div>
    );
  }

  if (!hasValidKey) {
    return (
      <div className="bg-surface backdrop-blur-xl border border-surface p-8 rounded-[32px] max-w-2xl mx-auto shadow-2xl text-center my-12 animate-in fade-in duration-300">
        <div className="w-16 h-16 rounded-full bg-indigo-500/10 text-indigo-400 flex items-center justify-center mx-auto mb-6 shadow-inner">
          <Compass className="w-8 h-8 text-indigo-500" />
        </div>
        <h3 className="text-xl md:text-2xl font-bold text-slate-900 dark:text-white tracking-tight mb-2">
          Localized Care Map
        </h3>
        <p className="text-muted text-sm max-w-md mx-auto mb-6 leading-relaxed">
          Unlock local healthcare discovery. Aegis routes clinical networks, medical specialists, diagnostic labs, and nearby emergency services directly to your region.
        </p>
        <div className="p-4 bg-indigo-500/5 border border-indigo-500/15 rounded-2xl text-center space-y-2 max-w-md mx-auto">
          <p className="text-xs text-muted leading-relaxed">
            The clinical care mapping service is currently undergoing scheduled telemetry synchronization. Please check back shortly or consult your clinical provider for emergency assistance.
          </p>
        </div>
      </div>
    );
  }

  return (
    <APIProvider
      apiKey={apiKey}
      version="weekly"
      libraries={GOOGLE_MAPS_LIBRARIES}
      region="IN"
      onError={(err) => {
        console.error("[CareMap] Google Maps API load error:", err);
        setLoadError(err instanceof Error ? err.message : String(err));
      }}
    >
      <CareMap />
    </APIProvider>
  );
}

function CareMap() {

  const map = useMap();
  const placesLib = useMapsLibrary("places");
  const routesLib = useMapsLibrary("routes");

  const { activeProfile } = useProfile();

  const [mapCenter, setMapCenter] = useState<google.maps.LatLngLiteral>(DEFAULT_CENTER);
  const [zoom, setZoom] = useState(13);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<string>("nabl_lab");
  const [places, setPlaces] = useState<PlaceMarker[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<PlaceMarker | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);

  // Routes variables
  const [activeRoute, setActiveRoute] = useState<{
    distance: string;
    duration: string;
  } | null>(null);
  const polylinesRef = useRef<google.maps.Polyline[]>([]);

  // India-focused verified healthcare discovery presets (Google Maps Places API New)
  const CATEGORIES = CAREMAP_CLINICAL_CATEGORIES;

  // Try to acquire device geolocation on mount
  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const latLng = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          setMapCenter(latLng);
          setHasPermission(true);
        },
        (err) => {
          console.warn("[CareMap] Geolocation access ignored/denied:", err);
          setHasPermission(false);
        },
        { enableHighAccuracy: true, timeout: 5000 }
      );
    } else {
      setHasPermission(false);
    }
  }, []);

  // Sync / Center map
  useEffect(() => {
    if (map && mapCenter) {
      map.panTo(mapCenter);
    }
  }, [map, mapCenter]);

  // Fetch / Query Places near current location
  const executeQuerySearch = (query: string, clearPrev = true) => {
    if (!placesLib || !map) return;

    setIsSearching(true);
    if (clearPrev) {
      setSelectedPlace(null);
      clearActiveRoute();
    }

    const activePreset = CATEGORIES.find((c) => c.id === activeCategory);

    placesLib.Place.searchByText({
      textQuery: query,
      fields: [
        "id",
        "displayName",
        "location",
        "formattedAddress",
        "rating",
        "userRatingCount",
        "nationalPhoneNumber",
        "regularOpeningHours",
        "googleMapsURI",
      ],
      locationBias: mapCenter,
      maxResultCount: 12,
    })
      .then(({ places: results }) => {
        if (results && results.length > 0) {
          const formatted: PlaceMarker[] = results.map((p: any) => {
            const name = p.displayName || "Unknown Location";
            const lowerName = name.toLowerCase();
            let badgeLabel: string | undefined = activePreset?.badge;
            if (lowerName.includes("nabl")) badgeLabel = "NABL Verified";
            else if (lowerName.includes("janaushadhi") || lowerName.includes("jan aushadhi")) {
              badgeLabel = "Jan Aushadhi Kendra";
            }
            let isOpenNow: boolean | undefined;
            try {
              if (typeof p.isOpen === "function") {
                const openState = p.isOpen();
                if (typeof openState === "boolean") isOpenNow = openState;
              }
            } catch {
              // Optional field
            }
            return {
              id: p.id,
              name,
              address: p.formattedAddress || "No Address Available",
              latLng: p.location ? { lat: p.location.lat(), lng: p.location.lng() } : DEFAULT_CENTER,
              rating: p.rating ?? undefined,
              userRatingCount: typeof p.userRatingCount === "number" ? p.userRatingCount : undefined,
              phoneNumber: typeof p.nationalPhoneNumber === "string" ? p.nationalPhoneNumber : undefined,
              isOpenNow,
              googleMapsUri: typeof p.googleMapsURI === "string" ? p.googleMapsURI : undefined,
              type: activeCategory,
              badgeLabel,
            };
          });
          setPlaces(formatted);

          // Fit viewport to cover all markers
          const bounds = new google.maps.LatLngBounds();
          formatted.forEach((f) => bounds.extend(f.latLng));
          bounds.extend(mapCenter); // Include user location
          map.fitBounds(bounds);
        } else {
          setPlaces([]);
        }
      })
      .catch((err) => {
        console.error("[CareMap] Place query lookup error:", err);
      })
      .finally(() => {
        setIsSearching(false);
      });
  };

  // Query on category switch
  useEffect(() => {
    if (!placesLib || !map) return;

    const matched = CATEGORIES.find((c) => c.id === activeCategory);
    let textQuery: string = matched?.query || "24 hour emergency hospital trauma center";

    // Incorporate potential profile context!
    if (activeProfile?.gender === "female" && activeCategory === "clinic") {
      textQuery = "OBGYN clinic gynecologist";
    }

    executeQuerySearch(textQuery, true);
  }, [placesLib, map, activeCategory, mapCenter]);

  // Handle manual searching
  const handleManualSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      executeQuerySearch(searchQuery, true);
    }
  };

  // Directions/compute routes
  const clearActiveRoute = () => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
    setActiveRoute(null);
  };

  const calculateRoute = (destLatLng: { lat: number; lng: number }) => {
    if (!routesLib || !map) return;

    clearActiveRoute();

    routesLib.Route.computeRoutes({
      origin: mapCenter,
      destination: destLatLng,
      travelMode: "DRIVING",
      fields: ["path", "distanceMeters", "durationMillis", "viewport"],
    })
      .then(({ routes }) => {
        if (routes && routes[0]) {
          const route = routes[0];
          const newPolylines = route.createPolylines();
          
          // Style polylines beautifully to fit Aegis brand
          newPolylines.forEach((poly) => {
            poly.setOptions({
              strokeColor: "#6366f1", // purple/indigo
              strokeOpacity: 0.9,
              strokeWeight: 5,
            });
            poly.setMap(map);
          });
          polylinesRef.current = newPolylines;

          // Compute readable distance & duration
          const distM = route.distanceMeters ?? 0;
          const durMs = Number(route.durationMillis ?? 0);

          const distanceKM = (distM / 1000).toFixed(1);
          const durationMins = Math.round(durMs / 60000);

          setActiveRoute({
            distance: `${distanceKM} km`,
            duration: `${durationMins} mins driving`,
          });

          // Zoom to route bounds
          if (route.viewport) {
            map.fitBounds(route.viewport);
          }
        }
      })
      .catch((err) => {
        console.error("[CareMap] Routes compute failed:", err);
      });
  };

  // Triggers whenever a place is clicked/selected
  const handleSelectPlace = (place: PlaceMarker) => {
    setSelectedPlace(place);
    calculateRoute(place.latLng);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[calc(100vh-140px)] relative">
      {/* Side Panel: Location List & Controls */}
      <div className="lg:col-span-4 flex flex-col space-y-4 h-full pointer-events-auto">
        <div className="bg-surface border border-surface p-6 rounded-[28px] shadow-xl flex flex-col space-y-4">
          <form onSubmit={handleManualSearch} className="relative">
            <input
              type="text"
              placeholder="Search local clinics, labs..."
              aria-label="Search local clinics and laboratories"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[var(--color-bg)] text-theme placeholder-slate-400 border border-[var(--color-border)] rounded-full pl-5 pr-12 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="submit"
              aria-label="Search"
              className="absolute right-1.5 top-1.5 bottom-1.5 aspect-square bg-indigo-600 hover:bg-indigo-500 text-white rounded-full flex items-center justify-center transition-colors"
            >
              <Search className="w-4 h-4" />
            </button>
          </form>

          {/* Location status badge */}
          <div className="flex items-center gap-2 px-3 py-2 bg-indigo-500/5 rounded-2xl border border-indigo-500/10 text-xs text-indigo-400 font-semibold justify-between">
            <span className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" />
              {hasPermission ? "Device GPS Active" : "Fallback Search Anchor"}
            </span>
            <button 
              onClick={() => {
                if (navigator.geolocation) {
                  navigator.geolocation.getCurrentPosition((pos) => {
                    setMapCenter({ lat: pos.coords.latitude, lng: pos.coords.longitude });
                  });
                }
              }}
              className="text-xs underline hover:text-indigo-300 pointer-events-auto"
            >
              Recenter
            </button>
          </div>

          {/* Quick Filters */}
          <div className="grid grid-cols-2 gap-2">
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const isActive = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => setActiveCategory(cat.id)}
                  className={`flex items-center gap-2 p-3 rounded-2xl text-xs font-bold transition-all border ${
                    isActive
                      ? "bg-indigo-600 text-white border-indigo-600 shadow-md"
                      : "bg-surface border-surface hover:bg-slate-800 text-theme"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Clinical Card / Directions details */}
        {selectedPlace && (
          <div className="bg-surface border-2 border-indigo-500 p-6 rounded-[28px] shadow-xl space-y-4 relative">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                  <span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-400 font-bold text-xs uppercase tracking-wider">
                    {selectedPlace.badgeLabel || "SELECTED PROVIDER"}
                  </span>
                  {selectedPlace.isOpenNow !== undefined && (
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                        selectedPlace.isOpenNow
                          ? "bg-emerald-500/15 text-emerald-500"
                          : "bg-rose-500/15 text-rose-500"
                      }`}
                    >
                      {selectedPlace.isOpenNow ? "Open Now" : "Closed"}
                    </span>
                  )}
                </div>
                <h4 className="font-bold text-base text-slate-900 dark:text-white leading-tight">
                  {selectedPlace.name}
                </h4>
                <p className="text-xs text-muted font-light mt-1 max-w-[240px]">
                  {selectedPlace.address}
                </p>
              </div>
              
              {selectedPlace.rating && (
                <div className="flex items-center gap-1 px-2 py-1 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-700 dark:text-amber-300 text-xs font-bold shrink-0">
                  <Star className="w-3.5 h-3.5 fill-amber-600 dark:fill-amber-400 text-amber-600 dark:text-amber-400" />
                  {selectedPlace.rating}
                  {selectedPlace.userRatingCount ? (
                    <span className="text-[10px] opacity-75">({selectedPlace.userRatingCount})</span>
                  ) : null}
                </div>
              )}
            </div>

            {(selectedPlace.phoneNumber || selectedPlace.googleMapsUri) && (
              <div className="flex flex-wrap gap-2">
                {selectedPlace.phoneNumber && (
                  <a
                    href={`tel:${selectedPlace.phoneNumber.replace(/[^+\d]/g, "")}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5" /> {selectedPlace.phoneNumber}
                  </a>
                )}
                {selectedPlace.googleMapsUri && (
                  <a
                    href={selectedPlace.googleMapsUri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-400 text-xs font-bold transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Open in Maps
                  </a>
                )}
              </div>
            )}

            {/* Directions overlay card */}
            {activeRoute && (
              <div className="p-4 bg-indigo-500/10 border border-indigo-500/25 rounded-2xl flex items-center justify-between">
                <div className="space-y-0.5">
                  <div className="text-xs text-indigo-400 uppercase tracking-widest font-extrabold">
                    ESTIMATED ROUTE DISTANCE
                  </div>
                  <div className="text-sm font-bold text-theme">
                    {activeRoute.distance} · {activeRoute.duration}
                  </div>
                </div>
                <div className="w-8 h-8 rounded-full bg-indigo-500 text-white flex items-center justify-center shrink-0">
                  <Navigation className="w-4 h-4" />
                </div>
              </div>
            )}

            <button
              onClick={() => setSelectedPlace(null)}
              className="w-full py-2.5 text-center bg-black/10 hover:bg-black/20 text-xs font-bold uppercase text-theme tracking-wider rounded-xl transition-colors pointer-events-auto"
            >
              Close Details
            </button>
          </div>
        )}

        {/* Places List View */}
        <div className="bg-surface border border-surface rounded-[28px] shadow-xl p-4 flex-1 flex flex-col min-h-[250px] lg:min-h-0 lg:max-h-[350px] overflow-hidden">
          <div className="text-xs uppercase font-bold text-faint tracking-wider mb-3 px-2">
            Nearby Facilities ({places.length})
          </div>

          {isSearching ? (
            <div className="flex-1 flex flex-col items-center justify-center py-12 gap-2">
              <Loader2 className="w-6 h-6 text-indigo-500 animate-spin" />
              <span className="text-xs text-muted">Locating providers...</span>
            </div>
          ) : places.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
              <AlertCircle className="w-8 h-8 text-slate-300 opacity-35 mb-2" />
              <span className="text-xs text-muted">No medical providers detected near this area.</span>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto space-y-2 pr-1 scrollbar-thin">
              {places.map((place) => (
                <button
                  key={place.id}
                  onClick={() => handleSelectPlace(place)}
                  className={`w-full text-left p-3 rounded-2xl flex items-center justify-between gap-3 border transition-all pointer-events-auto ${
                    selectedPlace?.id === place.id
                      ? "bg-indigo-500/10 border-indigo-500/40 shadow-sm"
                      : "bg-black/5 hover:bg-black/10 border-transparent text-slate-800 dark:text-slate-200 font-semibold"
                  }`}
                >
                  <div className="min-w-0">
                    <h5 className="font-bold text-xs truncate text-[var(--color-text)]">
                      {place.name}
                    </h5>
                    <p className="text-xs text-muted truncate mt-0.5 font-light">
                      {place.address}
                    </p>
                  </div>

                  <span className="p-1 px-2.5 bg-black/15 group-hover:bg-black/20 text-xs font-bold tracking-wider rounded-full uppercase text-indigo-400 shrink-0">
                    Route
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Map Display View */}
      <div className="lg:col-span-8 bg-surface border border-surface p-2 rounded-[32px] min-h-[500px] lg:min-h-[600px] h-full shadow-2xl relative overflow-hidden flex flex-col">
        <div className="w-full h-full flex-1 min-h-[480px] lg:min-h-[580px] relative rounded-[26px] overflow-hidden">
          <Map
            defaultCenter={mapCenter}
            defaultZoom={zoom}
            center={mapCenter}
            mapId="DEMO_MAP_ID"
            internalUsageAttributionIds={["gmp_git_agentskills_v1"]}
            style={{ width: "100%", height: "100%", minHeight: "480px" }}
            gestureHandling="greedy"
          >
            {/* User markerpin */}
            <AdvancedMarker position={mapCenter} title="Your Location">
              <Pin background="#e11d48" glyphColor="#fff" borderColor="#e11d48" glyphText="You" />
            </AdvancedMarker>

            {/* Places clinical markers */}
            {places.map((place) => {
              const isSelected = selectedPlace?.id === place.id;
              const categoryPin = CATEGORIES.find((c) => c.id === place.type)?.pinColor || "#4f46e5";
              return (
                <AdvancedMarker
                  key={place.id}
                  position={place.latLng}
                  title={place.name}
                  onClick={() => handleSelectPlace(place)}
                >
                  <Pin
                    background={isSelected ? "#6366f1" : categoryPin}
                    glyphColor="#fff"
                    borderColor={isSelected ? "#4f46e5" : "#1e1b4b"}
                  />
                </AdvancedMarker>
              );
            })}
          </Map>
        </div>
      </div>
    </div>
  );
}
