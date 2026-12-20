import React, { useEffect, useRef, useState } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  CircleMarker,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';
import { BusRoute, FleetTrackingItem } from '../types';

/**
 * Creates a small Neo-Brutalist side-profile running bus DivIcon.
 * When status === 'live', the bus shows spinning wheels, chassis bounce,
 * trailing speed lines, and a pulsing live radar ring.
 */
function createRunningBusIcon(
  busNumber: string,
  status: string,
  facingLeft: boolean
) {
  const isLive = status === 'live';
  const bodyColor =
    status === 'offline_stale'
      ? '#FFA1AD'
      : status === 'idle' || status === 'maintenance'
        ? '#A2DCF3'
        : '#FFDF00';

  const flipStyle = facingLeft ? 'transform: scaleX(-1);' : '';
  const runningClass = isLive ? 'kec-bus-running' : '';

  const html = `
    <div style="position:relative;width:86px;height:56px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;pointer-events:auto;">
      <div style="background:${bodyColor};color:#111111;border:2px solid #111111;border-radius:6px;padding:1px 6px;font-weight:800;font-size:10px;line-height:1.25;box-shadow:2px 2px 0 #111111;white-space:nowrap;margin-bottom:2px;">
        ${busNumber}${isLive ? ' • LIVE' : ''}
      </div>
      ${
        isLive
          ? `<div class="kec-bus-pulse-ring" style="position:absolute;bottom:2px;width:44px;height:18px;border-radius:999px;background:rgba(185,239,165,0.75);border:2px solid #111111;z-index:0;"></div>`
          : ''
      }
      <div class="${runningClass}" style="position:relative;z-index:1;width:54px;height:32px;${flipStyle}">
        <svg viewBox="0 0 64 38" width="54" height="32" fill="none" xmlns="http://www.w3.org/2000/svg">
          ${
            isLive
              ? `<g class="kec-bus-speed-lines">
                   <line x1="1" y1="14" x2="8" y2="14" stroke="#111111" stroke-width="2.4" stroke-linecap="round"/>
                   <line x1="0" y1="20" x2="6" y2="20" stroke="#111111" stroke-width="2.4" stroke-linecap="round"/>
                   <line x1="2" y1="26" x2="8" y2="26" stroke="#111111" stroke-width="2.4" stroke-linecap="round"/>
                 </g>`
              : ''
          }
          <!-- Bus Body -->
          <path d="M10 8 C10 5.5 12 4 14.5 4 L51 4 C54.5 4 57 7 58.5 12 L60 24 C60 26.5 58 28 55.5 28 L12.5 28 C10.8 28 10 26.8 10 25 Z"
                fill="${bodyColor}" stroke="#111111" stroke-width="3" stroke-linejoin="round"/>
          <!-- Roof stripe -->
          <rect x="14" y="7" width="34" height="3" rx="1.5" fill="#111111"/>
          <!-- Windows -->
          <rect x="14" y="12" width="9" height="8" rx="1.5" fill="#E8F6FF" stroke="#111111" stroke-width="2"/>
          <rect x="25" y="12" width="9" height="8" rx="1.5" fill="#E8F6FF" stroke="#111111" stroke-width="2"/>
          <rect x="36" y="12" width="9" height="8" rx="1.5" fill="#E8F6FF" stroke="#111111" stroke-width="2"/>
          <!-- Front windshield -->
          <path d="M47 12 L55 12 L56.5 20 L47 20 Z" fill="#E8F6FF" stroke="#111111" stroke-width="2" stroke-linejoin="round"/>
          <!-- Headlight & taillight -->
          <circle cx="57.5" cy="23.5" r="2.2" fill="#FFFFFF" stroke="#111111" stroke-width="1.5"/>
          <rect x="10.5" y="21" width="2.5" height="4" rx="1" fill="#FFA1AD" stroke="#111111" stroke-width="1"/>
          <!-- Rear Wheel -->
          <g class="kec-bus-wheel">
            <circle cx="21" cy="29" r="5.5" fill="#111111"/>
            <circle cx="21" cy="29" r="2.2" fill="#FFFFFF"/>
            <line x1="21" y1="24.5" x2="21" y2="33.5" stroke="#FFDF00" stroke-width="1.2"/>
          </g>
          <!-- Front Wheel -->
          <g class="kec-bus-wheel">
            <circle cx="48" cy="29" r="5.5" fill="#111111"/>
            <circle cx="48" cy="29" r="2.2" fill="#FFFFFF"/>
            <line x1="48" y1="24.5" x2="48" y2="33.5" stroke="#FFDF00" stroke-width="1.2"/>
          </g>
        </svg>
      </div>
    </div>
  `;

  return L.divIcon({
    className: 'kec-running-bus-marker',
    html,
    iconSize: [86, 56],
    iconAnchor: [43, 50],
  });
}

/**
 * Smoothly interpolates marker position between GPS updates using requestAnimationFrame
 * so the small bus glides like it is running along the route.
 */
const AnimatedBusMarker: React.FC<{
  item: FleetTrackingItem;
  highlighted: boolean;
}> = ({ item, highlighted }) => {
  const targetLat = item.activeTrip?.lastLatitude;
  const targetLng = item.activeTrip?.lastLongitude;

  const [pos, setPos] = useState<[number, number] | null>(() =>
    typeof targetLat === 'number' && typeof targetLng === 'number'
      ? [targetLat, targetLng]
      : null
  );
  const [facingLeft, setFacingLeft] = useState<boolean>(false);
  const prevRef = useRef<[number, number] | null>(pos);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof targetLat !== 'number' || typeof targetLng !== 'number') return;

    const start = prevRef.current;
    if (!start) {
      const initial: [number, number] = [targetLat, targetLng];
      prevRef.current = initial;
      setPos(initial);
      return;
    }

    if (start[0] === targetLat && start[1] === targetLng) return;

    if (targetLng < start[1] - 0.00005) {
      setFacingLeft(true);
    } else if (targetLng > start[1] + 0.00005) {
      setFacingLeft(false);
    }

    const durationMs = 1200;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const lat = start[0] + (targetLat - start[0]) * eased;
      const lng = start[1] + (targetLng - start[1]) * eased;
      const nextPos: [number, number] = [lat, lng];
      prevRef.current = nextPos;
      setPos(nextPos);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(step);
      }
    };

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(step);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [targetLat, targetLng]);

  if (!pos) return null;

  const visualStatus = highlighted ? 'live' : item.trackingStatus;

  return (
    <Marker
      position={pos}
      icon={createRunningBusIcon(item.bus.busNumber, visualStatus, facingLeft)}
    >
      <Popup>
        <div className="font-sans text-xs space-y-1 min-w-[180px]">
          <div className="font-extrabold text-sm text-[#111111]">
            {item.bus.busNumber} ({item.bus.registrationNumber})
          </div>
          <div>
            <strong>Route:</strong> {item.route?.routeName || 'Unassigned'}
          </div>
          <div>
            <strong>Driver:</strong> {item.driver?.name || 'Unassigned'}
          </div>
          <div>
            <strong>Status:</strong>{' '}
            {item.trackingStatus === 'live'
              ? 'Running (Live GPS)'
              : item.trackingStatus === 'offline_stale'
                ? 'Stale / Offline GPS'
                : item.trackingStatus}
          </div>
          <div>
            <strong>Next Stop:</strong> {item.progress.nextStop?.name || 'End of Route'}
          </div>
          <div>
            <strong>ETA:</strong> {item.eta.etaLabel}
          </div>
          {item.activeTrip?.lastLocationAt && (
            <div>
              <strong>Updated:</strong>{' '}
              {new Date(item.activeTrip.lastLocationAt).toLocaleTimeString()}
            </div>
          )}
          {item.activeTrip?.isSimulated && (
            <div className="text-[11px] font-bold text-amber-700">
              Demo GPS Simulation
            </div>
          )}
        </div>
      </Popup>
    </Marker>
  );
};

const FitBoundsHelper: React.FC<{ points: [number, number][]; fitKey: string }> = ({
  points,
  fitKey,
}) => {
  const map = useMap();
  const lastKeyRef = useRef<string>('');

  useEffect(() => {
    if (lastKeyRef.current === fitKey) return;
    if (points.length >= 2) {
      map.fitBounds(points, { padding: [36, 36], maxZoom: 14 });
      lastKeyRef.current = fitKey;
    } else if (points.length === 1) {
      map.setView(points[0], 14);
      lastKeyRef.current = fitKey;
    }
  }, [map, points, fitKey]);
  return null;
};

const FollowBusHelper: React.FC<{ position: [number, number] | null; enabled: boolean }> = ({
  position,
  enabled,
}) => {
  const map = useMap();
  useEffect(() => {
    if (enabled && position) map.panTo(position, { animate: true, duration: 0.6 });
  }, [map, position, enabled]);
  return null;
};

interface LiveBusMapProps {
  fleet?: FleetTrackingItem[];
  route?: BusRoute | null;
  height?: string;
  highlightedBusId?: string | null;
  currentStopIndex?: number;
  followBus?: boolean;
}

const KEC_CENTER: [number, number] = [11.2742, 77.6070];

export const LiveBusMap: React.FC<LiveBusMapProps> = ({
  fleet = [],
  route = null,
  height = '380px',
  highlightedBusId = null,
  currentStopIndex = 0,
  followBus = true,
}) => {
  const activeRoute = route || fleet[0]?.route || null;
  const orderedStops = [...(activeRoute?.stops || [])].sort((a, b) => a.order - b.order);
  const polylineCoords: [number, number][] = orderedStops.map((s) => [s.latitude, s.longitude]);

  const busCoords: [number, number][] = fleet
    .filter((f) => f.activeTrip?.lastLatitude && f.activeTrip?.lastLongitude)
    .map((f) => [f.activeTrip!.lastLatitude!, f.activeTrip!.lastLongitude!]);

  const fitPoints: [number, number][] = [...polylineCoords, ...busCoords];
  if (fitPoints.length === 0) fitPoints.push(KEC_CENTER);
  const followedPosition = busCoords[0] || null;
  const [manualFollow, setManualFollow] = useState(followBus);
  const [fullRouteKey, setFullRouteKey] = useState(0);

  return (
    <div
      className="relative overflow-hidden border-[3px] border-[#111111] dark:border-[#FAFBF1] rounded-[12px] shadow-[5px_6px_0_#111111]"
      style={{ height }}
    >
      <MapContainer center={KEC_CENTER} zoom={12} style={{ width: '100%', height: '100%' }}>
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBoundsHelper points={fitPoints} fitKey={activeRoute?._id || highlightedBusId || 'all'} />
        <FitBoundsHelper
          points={fitPoints}
          fitKey={`full-route-${fullRouteKey}-${activeRoute?._id || 'all'}`}
        />
        <FollowBusHelper position={followedPosition} enabled={manualFollow} />

        {/* Road / Route polyline */}
        {polylineCoords.length > 1 && (
          <>
            <Polyline
              positions={polylineCoords}
              pathOptions={{ color: '#111111', weight: 6, opacity: 0.85 }}
            />
            <Polyline
              positions={polylineCoords}
              pathOptions={{ color: '#FFDF00', weight: 2.5, opacity: 0.95, dashArray: '8 8' }}
            />
          </>
        )}

        {/* Ordered bus stops */}
        {orderedStops.map((stop, idx) => {
          const isCurrent = idx === currentStopIndex;
          const isLast = idx === orderedStops.length - 1;
          const visit = fleet[0]?.activeTrip?.stopVisits?.find((item) => item.stopIndex === idx);
          const isPassed =
            visit?.status === 'Passed' ||
            Boolean(fleet[0]?.progress.completedStopIndices.includes(idx));
          const isReached = visit?.status === 'Reached';
          return (
            <CircleMarker
              key={stop._id || `${stop.name}-${idx}`}
              center={[stop.latitude, stop.longitude]}
              radius={isCurrent || isLast ? 9 : 7}
              pathOptions={{
                color: '#111111',
                weight: 2.5,
                fillColor: isPassed
                  ? '#55C65A'
                  : isReached || isCurrent
                    ? '#FFDF00'
                    : isLast
                      ? '#FFA1AD'
                      : '#A2DCF3',
                fillOpacity: 1,
              }}
            >
              <Popup>
                <div className="font-sans text-xs">
                  <div className="font-extrabold text-[#111111]">
                    Stop {idx + 1}: {stop.name}
                  </div>
                  {stop.morningTime && <div>Morning: {stop.morningTime}</div>}
                  {stop.eveningTime && <div>Evening: {stop.eveningTime}</div>}
                </div>
              </Popup>
            </CircleMarker>
          );
        })}

        {/* Animated running bus markers */}
        {fleet.map((item) => (
          <AnimatedBusMarker
            key={item.bus._id}
            item={item}
            highlighted={highlightedBusId === item.bus._id && item.trackingStatus === 'live'}
          />
        ))}
      </MapContainer>
      {fleet.length > 0 && (
        <div className="absolute bottom-3 left-3 z-[1000] flex gap-2">
          <button
            type="button"
            onClick={() => setManualFollow((value) => !value)}
            className={`nb-btn px-3 py-2 text-[10px] ${
              manualFollow ? 'bg-[#B9EFA5] text-[#111111]' : 'bg-white text-[#111111]'
            }`}
          >
            {manualFollow ? 'Following Bus' : 'Follow Bus'}
          </button>
          <button
            type="button"
            onClick={() => setFullRouteKey((value) => value + 1)}
            className="nb-btn bg-white px-3 py-2 text-[10px] text-[#111111]"
          >
            Full Route
          </button>
        </div>
      )}
    </div>
  );
};
