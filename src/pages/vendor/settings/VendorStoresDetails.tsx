import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Store as StoreIcon, Plus, MapPin, Building2, ChevronRight } from 'lucide-react';
import { Button } from '@stackloop/ui';
import CustomSettingsHeader from '@/src/components/layout/CustomSettingsHeader';
import { authApi, productApi } from '../../../../lib/api';
import { UserProfile, UserProfileSection } from '../../../types';
import type { Store } from '../../../../lib/types';

const CACHE_KEY = 'vendor_profile_cache';

export interface VendorStoreItem {
  storeID?: string;
  id?: string;
  storeName?: string;
  name?: string;
  businessType?: string;
  cityTown?: string;
  locationDetails?: any;
}

export const VendorStoresDetails: React.FC = () => {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<UserProfile | null>(() => {
    const cached = localStorage.getItem(CACHE_KEY);
    return cached ? JSON.parse(cached) : null;
  });
  const [fetchedStores, setFetchedStores] = useState<Store[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadStoresAndProfile = async () => {
      try {
        setLoading(true);
        const [profileData, storesData] = await Promise.allSettled([
          authApi.getProfile(),
          productApi.getStores(),
        ]);

        if (profileData.status === 'fulfilled') {
          setProfile(profileData.value);
          localStorage.setItem(CACHE_KEY, JSON.stringify(profileData.value));
        }

        if (storesData.status === 'fulfilled') {
          setFetchedStores(storesData.value || []);
        }
      } catch (err) {
        console.error('Failed to load vendor stores:', err);
      } finally {
        setLoading(false);
      }
    };

    loadStoresAndProfile();
  }, []);

  const profileAny = profile as any;
  // Handle profile.stores array format for both individual & organization types
  const profileStoresArray: VendorStoreItem[] = Array.isArray(profileAny?.stores)
    ? profileAny.stores
    : Array.isArray(profileAny?.otherInfo?.stores)
    ? profileAny.otherInfo.stores
    : [];

  // Merge full fetched stores with profile summary stores
  const displayStores: VendorStoreItem[] = fetchedStores.length > 0
    ? fetchedStores.map((s: any) => ({
        storeID: s.id || s.storeID,
        id: s.id || s.storeID,
        storeName: s.storeName || s.name,
        name: s.storeName || s.name,
        businessType: s.businessType,
        cityTown: s.cityTown || s.locationDetails?.city,
        locationDetails: s.locationDetails,
      }))
    : profileStoresArray.map((s) => ({
        storeID: s.storeID || s.id,
        id: s.storeID || s.id,
        storeName: s.storeName || s.name || 'Store',
        name: s.storeName || s.name || 'Store',
        businessType: s.businessType,
        cityTown: s.cityTown,
        locationDetails: s.locationDetails,
      }));

  return (
    <div className="min-h-screen bg-background text-foreground font-sans antialiased pb-24">
      <CustomSettingsHeader
        title="Store Outlets & Locations"
        rightContent={
          <Button
            size="sm"
            onClick={() => navigate('/vendor/products/add-store')}
            className="bg-primary hover:bg-primary/90 text-white text-xs font-bold h-8 px-3 gap-1.5 rounded-xl"
          >
            <Plus className="w-4 h-4" />
            Add Store
          </Button>
        }
      />

      <div className="px-4 pt-4 space-y-4">
        <div className="bg-white rounded-2xl p-4 border border-border/50 shadow-sm space-y-1">
          <div className="flex items-center gap-2 text-primary font-bold text-sm">
            <Building2 className="w-4 h-4" />
            <span>Account Type: <span className="capitalize">{profileAny?.accountType || 'Vendor'}</span></span>
          </div>
          <p className="text-xs text-foreground/60">
            Below are the registered stores associated with your vendor account.
          </p>
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm font-semibold text-foreground/50 animate-pulse">
            Loading stores...
          </div>
        ) : displayStores.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 border border-border/50 text-center space-y-4 shadow-sm">
            <div className="w-12 h-12 rounded-full bg-secondary text-foreground/40 flex items-center justify-center mx-auto">
              <StoreIcon className="w-6 h-6" />
            </div>
            <div>
              <p className="text-base font-bold text-foreground">No Stores Registered</p>
              <p className="text-xs text-foreground/50 mt-1 max-w-xs mx-auto">
                You currently have no active store outlets. Add a new store location to start listing products.
              </p>
            </div>
            <Button
              onClick={() => navigate('/vendor/products/add-store')}
              className="bg-primary hover:bg-primary/90 text-white font-bold text-xs h-10 px-6 rounded-xl"
            >
              Add Store Outlet
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {displayStores.map((store, index) => {
              const name = store.storeName || store.name || `Store #${index + 1}`;
              const city = store.cityTown || store.locationDetails?.city || store.locationDetails?.address || 'Location registered';
              return (
                <div
                  key={store.storeID || store.id || index}
                  className="bg-white rounded-2xl p-4 border border-border/50 shadow-sm flex items-center justify-between hover:border-primary/30 transition-colors"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <StoreIcon className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-foreground">{name}</h4>
                      <div className="flex items-center gap-1 text-xs text-foreground/55 mt-0.5">
                        <MapPin className="w-3.5 h-3.5 text-foreground/40 shrink-0" />
                        <span>{city}</span>
                      </div>
                      {store.businessType && (
                        <span className="inline-block mt-1 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-secondary text-foreground/70">
                          {store.businessType}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default VendorStoresDetails;
