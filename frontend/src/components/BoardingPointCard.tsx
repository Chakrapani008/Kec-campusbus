import React, { useMemo } from 'react';
import { MapPin, Clock, Route as RouteIcon, Navigation } from 'lucide-react';
import { BusRoute, FleetTrackingItem } from '../types';

interface BoardingPointCardProps {
  boardingPoint?: string;
  route: BusRoute | null;
  fleetItem: FleetTrackingItem | null;
}

export const BoardingPointCard: React.FC<BoardingPointCardProps> = ({
  boardingPoint,
  route,
  fleetItem,
}) => {
  const boarding = useMemo(() => {
    if (!route || !boardingPoint) return null;
    return [...route.stops]
      .sort((a, b) => a.order - b.order)
      .find((stop) => stop.name.toLowerCase() === boardingPoint.toLowerCase()) || null;
  }, [route, boardingPoint]);

  if (!fleetItem || !boarding) {
    return (
      <div className="nb-card-surface p-4">
        <div className="text-xs font-extrabold uppercase opacity-70">My Boarding Stop</div>
        <div className="mt-2 text-sm font-bold">No matching boarding stop assigned.</div>
      </div>
    );
  }

  const stops = [...(route?.stops || [])].sort((a, b) => a.order - b.order);
  const boardingIndex = stops.findIndex((stop) => stop._id === boarding._id);
  const visit = fleetItem.activeTrip?.stopVisits?.find((item) => item.stopIndex === boardingIndex);
  const passed = visit?.status === 'Passed' || fleetItem.progress.completedStopIndices.includes(boardingIndex);
  const reached = visit?.status === 'Reached';
  const remaining = Math.max(0, boardingIndex - fleetItem.progress.currentStopIndex);
  const status = passed
    ? 'Bus already passed your boarding point'
    : reached
      ? 'Your bus has reached your boarding point'
      : remaining <= 1
        ? 'Your bus is approaching your boarding point'
        : `Your bus is ${remaining} stops away`;

  return (
    <div className="nb-card-surface p-4 sm:p-5 border-l-[6px] border-l-[#FFDF00]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[10px] font-extrabold uppercase tracking-wide opacity-70">My Boarding Stop</div>
          <div className="mt-1 flex items-center gap-2 text-base font-extrabold">
            <MapPin className="h-4 w-4" />
            {boarding.name}
          </div>
        </div>
        <div className="rounded-full border-2 border-[#111111] bg-[#B9EFA5] px-2 py-1 text-[9px] font-black text-[#111111]">
          {passed ? 'PASSED' : reached ? 'REACHED' : 'TRACKING'}
        </div>
      </div>
      <div className="mt-3 text-xs font-extrabold">{status}</div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-md border-2 border-[#111111]/15 p-2">
          <div className="flex items-center gap-1 text-[9px] font-bold uppercase opacity-70">
            <Clock className="h-3 w-3" /> ETA
          </div>
          <div className="mt-1 text-xs font-extrabold">{fleetItem.eta.etaLabel}</div>
        </div>
        <div className="rounded-md border-2 border-[#111111]/15 p-2">
          <div className="flex items-center gap-1 text-[9px] font-bold uppercase opacity-70">
            <RouteIcon className="h-3 w-3" /> Remaining
          </div>
          <div className="mt-1 text-xs font-extrabold">{remaining} stops</div>
        </div>
      </div>
    </div>
  );
};
