import React, { useMemo } from 'react';
import { Check, MapPin, Bus as BusIcon } from 'lucide-react';
import { BusRoute, FleetTrackingItem } from '../types';

interface RouteTimelineProps {
  route: BusRoute;
  fleetItem: FleetTrackingItem;
  boardingPoint?: string;
  shift?: 'morning' | 'evening';
}

export const RouteTimeline: React.FC<RouteTimelineProps> = ({
  route,
  fleetItem,
  boardingPoint = '',
  shift = 'morning',
}) => {
  const stops = useMemo(() => [...route.stops].sort((a, b) => a.order - b.order), [route.stops]);
  const visits = new Map(
    (fleetItem.activeTrip?.stopVisits || []).map((visit) => [visit.stopIndex, visit])
  );

  return (
    <div className="nb-card-surface p-4 sm:p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-display font-extrabold text-lg">Route Progress</h2>
        <span className="text-[10px] font-extrabold uppercase nb-badge bg-[#A2DCF3] text-[#111111]">
          {fleetItem.activeTrip?.isSimulated ? 'Demo GPS' : 'Live GPS'}
        </span>
      </div>
      <div className="max-h-[520px] overflow-y-auto pr-1">
        <ol className="relative">
          {stops.map((stop, idx) => {
            const visit = visits.get(idx);
            const passed = visit?.status === 'Passed' || fleetItem.progress.completedStopIndices.includes(idx);
            const reached = visit?.status === 'Reached';
            const next = fleetItem.progress.nextStop?.name === stop.name;
            const isBoarding = boardingPoint.toLowerCase() === stop.name.toLowerCase();
            const isLast = idx === stops.length - 1;
            const scheduled = shift === 'evening' ? stop.eveningTime : stop.morningTime;
            const status = passed ? 'Passed' : reached ? 'Bus Reached' : next ? 'Next Stop' : 'Upcoming';

            return (
              <li key={stop._id || idx} className="relative flex gap-3 pb-5 last:pb-1">
                {idx < stops.length - 1 && (
                  <div
                    className={`absolute left-[15px] top-8 h-[calc(100%-22px)] w-[4px] border-x border-[#111111] ${
                      passed ? 'bg-[#55C65A]' : 'bg-[#D9D9D9]'
                    }`}
                  />
                )}
                <div
                  className={`relative z-10 mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-[3px] border-[#111111] ${
                    passed
                      ? 'bg-[#55C65A] text-white'
                      : reached
                        ? 'bg-[#FFDF00] text-[#111111] shadow-[0_0_0_5px_rgba(255,223,0,.35)]'
                        : next
                          ? 'bg-[#A2DCF3] text-[#111111]'
                          : 'bg-[#E6E6E6] text-[#111111]'
                  }`}
                >
                  {passed ? (
                    <Check className="h-4 w-4" strokeWidth={3} />
                  ) : reached ? (
                    <BusIcon className="h-4 w-4" />
                  ) : isLast ? (
                    <MapPin className="h-4 w-4" />
                  ) : (
                    <span className="text-[10px] font-black">{idx + 1}</span>
                  )}
                </div>
                <div
                  className={`min-w-0 flex-1 rounded-[10px] border-2 p-3 ${
                    reached || next
                      ? 'border-[#111111] bg-[#FFDF00]/25 shadow-[3px_3px_0_#111111]'
                      : 'border-[#111111]/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-extrabold">
                        {stop.name}
                        {isBoarding && (
                          <span className="ml-2 rounded border border-[#111111] bg-[#A2DCF3] px-1.5 py-0.5 text-[9px] font-black text-[#111111]">
                            MY STOP
                          </span>
                        )}
                      </div>
                      <div className={`mt-1 text-[10px] font-extrabold uppercase ${
                        passed ? 'text-[#16833A]' : reached ? 'text-[#111111]' : 'text-[#777]'
                      }`}>
                        {status}
                      </div>
                    </div>
                    <div className="text-right text-[10px] font-bold">
                      {passed && visit?.actualArrivalTime
                        ? new Date(visit.actualArrivalTime).toLocaleTimeString('en-IN', {
                            timeZone: 'Asia/Kolkata',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : reached
                          ? visit?.actualArrivalTime
                            ? new Date(visit.actualArrivalTime).toLocaleTimeString('en-IN', {
                                timeZone: 'Asia/Kolkata',
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : 'Reached'
                          : next
                            ? fleetItem.eta.etaLabel
                            : scheduled || 'Scheduled'}
                    </div>
                  </div>
                  {reached && (
                    <div className="mt-2 text-[10px] font-bold text-[#111111]">
                      Bus has reached this stop
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
};
