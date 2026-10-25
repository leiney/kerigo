import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  MapPin,
  Navigation,
  CheckCircle,
  Phone,
  Info,
  Plus,
  Compass,
} from 'lucide-react';
import { Button } from '@stackloop/ui';
import BottomNav from '../../components/BottomNav';
import CustomSettingsHeader from '@/src/components/layout/CustomSettingsHeader';
import { useAuth } from '../../context/AuthContext';
import { authApi } from '../../../lib/api';
import type { LocationDetails } from '../../../lib/types';

const extractLocation = (userData: any): LocationDetails | null => {
  if (!userData) return null;
  const raw =
    userData?.extraData?.location ||
    userData?.location ||
    userData?.locationDetails ||
    userData?.otherData?.location ||
    userData?.otherInfo?.location;

  if (raw && (raw.address || raw.city || raw.latitude)) {
    return {
      latitude: Number(raw.latitude) || 0,
      longitude: Number(raw.longitude) || 0,
      address: raw.address || raw.location || '',
      city: raw.city || raw.town || '',
      country: raw.country || 'Kenya',
      postalCode: raw.postalCode || raw.postcode || '',
    };
  }

  try {
    const stored = localStorage.getItem('checkout-dropoff-location');
    if (stored) {
      const parsed = JSON.parse(stored);
      if (parsed && (parsed.address || parsed.city || parsed.latitude)) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }

  return null;
};

export const Addresses: React.FC = () => {
  const navigate = useNavigate();
  const routerLocation = useLocation();
  const { user, updateUser } = useAuth();

  const [currentLocation, setCurrentLocation] = useState<LocationDetails | null>(() => {
    const state = routerLocation.state as { locationDetails?: LocationDetails } | null;
    if (state?.locationDetails) {
      return state.locationDetails;
    }
    return extractLocation(user);
  });
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const fetchFreshLocation = async () => {
      try {
        setIsLoading(true);
        const freshProfile = await authApi.getProfile();
        if (!isMounted) return;
        if (freshProfile) {
          updateUser(freshProfile);
          const loc = extractLocation(freshProfile);
          if (loc) {
            setCurrentLocation(loc);
          }
        }
      } catch (err) {
        console.error('Failed to load profile location:', err);
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    fetchFreshLocation();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    const loc = extractLocation(user);
    if (loc) {
      setCurrentLocation(loc);
    }
  }, [user]);

  const handleChangeLocation = () => {
    navigate('/vendor/location-picker', {
      state: {
        returnTo: '/settings/addresses',
        locationDetails: currentLocation || undefined,
        title: 'Delivery Location',
        subtitle: 'Select or update your delivery address',
      },
    });
  };

  const userPhone = user?.phoneNo || (user as any)?.phone || '';

  return (
    <div className="min-h-screen bg-background text-foreground font-sans antialiased pb-24">
      <CustomSettingsHeader
        title="Delivery Address"
        rightContent={
          <button
            onClick={handleChangeLocation}
            className="flex items-center gap-1.5 text-primary text-xs font-bold hover:bg-primary/5 px-3 py-2 rounded-full transition-colors"
          >
            <MapPin className="w-4 h-4" />
            {currentLocation ? 'Change Location' : 'Set Location'}
          </button>
        }
      />

      <div className="px-4 space-y-6">
        {/* --- Active Delivery Location Card --- */}
        {currentLocation && (
          <div>
            <div className="flex items-center justify-between mb-3 ml-1">
              <h2 className="text-xs font-semibold text-foreground/50 uppercase tracking-wider">
                Current Delivery Location
              </h2>
              <span className="bg-primary/10 text-primary text-[10px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1">
                <CheckCircle className="w-3 h-3 fill-current" /> Active
              </span>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-border/50 shadow-sm relative space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center shrink-0 mt-0.5">
                  <MapPin className="w-5 h-5 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-sm font-bold text-foreground leading-snug">
                    {currentLocation.address || 'Delivery Address'}
                  </h3>
                  {currentLocation.city && (
                    <p className="text-xs text-foreground/70 mt-0.5">{currentLocation.city}</p>
                  )}
                  {currentLocation.country && (
                    <p className="text-xs text-foreground/50">{currentLocation.country}</p>
                  )}
                  {Boolean(currentLocation.latitude && currentLocation.longitude) && (
                    <p className="text-[11px] text-foreground/40 mt-1 font-mono flex items-center gap-1">
                      <Compass className="w-3 h-3 inline" />
                      {Number(currentLocation.latitude).toFixed(4)}, {Number(currentLocation.longitude).toFixed(4)}
                    </p>
                  )}
                </div>
              </div>

              {/* Customer Contact Phone Number */}
              {userPhone && (
                <div className="flex items-center gap-2 pt-3 border-t border-border/50">
                  <div className="w-6 h-6 bg-secondary rounded-full flex items-center justify-center shrink-0">
                    <Phone className="w-3 h-3 text-foreground/60" />
                  </div>
                  <p className="text-xs font-semibold text-foreground">{userPhone}</p>
                </div>
              )}

              {/* Action Button to Change Location */}
              <div className="pt-2">
                <Button
                  onClick={handleChangeLocation}
                  variant="outline"
                  className="w-full flex items-center justify-center gap-2 text-xs font-bold py-2.5 border-primary/30 text-primary hover:bg-primary/5 rounded-xl"
                >
                  <Navigation className="w-4 h-4" />
                  Change Delivery Location
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* --- Empty State: No Location Set --- */}
        {!currentLocation && !isLoading && (
          <div className="bg-white rounded-2xl p-6 border border-border/50 shadow-sm text-center space-y-4">
            <div className="w-14 h-14 bg-primary/10 rounded-full flex items-center justify-center mx-auto text-primary">
              <MapPin className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">No Delivery Location Set</h3>
              <p className="text-xs text-foreground/60 mt-1 max-w-xs mx-auto">
                Set your delivery address so stores and riders can deliver orders straight to your doorstep.
              </p>
            </div>
            <Button
              onClick={handleChangeLocation}
              className="bg-primary hover:bg-primary/90 text-white font-bold text-xs px-6 py-2.5 rounded-full shadow-sm"
            >
              <Plus className="w-4 h-4 mr-1.5 inline" />
              Set Delivery Location
            </Button>
          </div>
        )}

        {/* --- Loading Skeleton --- */}
        {!currentLocation && isLoading && (
          <div className="bg-white rounded-2xl p-6 border border-border/50 shadow-sm text-center">
            <p className="text-xs text-foreground/40 animate-pulse">Loading delivery location...</p>
          </div>
        )}

        {/* --- Info Note --- */}
        <div className="bg-info/5 border border-info/10 rounded-xl p-3 flex items-start gap-3">
          <div className="w-8 h-8 bg-white rounded-full flex items-center justify-center shrink-0 shadow-sm border border-info/20">
            <Info className="w-4 h-4 text-info" />
          </div>
          <p className="text-xs text-foreground/60 leading-relaxed mt-0.5">
            Your delivery location is used to calculate delivery fees, show stores delivering to your area, and guide riders to your doorstep.
          </p>
        </div>
      </div>

      {/* --- Bottom Navigation --- */}
      <BottomNav />
    </div>
  );
};