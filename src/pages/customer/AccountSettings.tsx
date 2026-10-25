import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  User,
  MapPin,
  Wallet,
  ShoppingBag,
  Bell,
  Settings,
  Shield,
  HelpCircle,
  Info,
  LogOut,
  ChevronRight,
  CheckCircle,
} from 'lucide-react';
import BottomNav from '../../components/BottomNav';
import CustomSettingsHeader from '@/src/components/layout/CustomSettingsHeader';
import { ImageWithFallback } from '../../components/shared/ImageWithFallback';
import { useAuth } from '../../context/AuthContext';
import { authApi } from '../../../lib/api';
import type { UserProfile } from '../../types';
import { BASE_URL, TENANT_ID } from '@/config';

const CACHE_KEY = 'customer_profile_cache';

const getDisplayName = (user: UserProfile | null) => {
  if (!user) {
    return 'Customer';
  }

  const namedUser = user as UserProfile & { name?: string; phone?: string };
  const fullName = user.fullName ?? namedUser.name ?? user.username ?? '';

  return fullName || user.email || 'Customer';
};

const getPhoneNumber = (user: UserProfile | null) => {
  if (!user) {
    return '';
  }

  const namedUser = user as UserProfile & { phone?: string };

  return user.phoneNo || namedUser.phone || '';
};

const getAvatarInitials = (name: string) => name.trim().slice(0, 2).toUpperCase() || 'CU';

export const AccountSettings: React.FC = () => {
  const navigate = useNavigate();
  const { user: authUser, logout, updateUser } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(() => {
    const cached = localStorage.getItem(CACHE_KEY);
    if (cached) {
      try {
        return JSON.parse(cached);
      } catch {
        // ignore
      }
    }
    return authUser || null;
  });

  useEffect(() => {
    let isMounted = true;
    const fetchProfile = async () => {
      try {
        const data = await authApi.getProfile();
        if (isMounted && data) {
          setProfile(data);
          localStorage.setItem(CACHE_KEY, JSON.stringify(data));
          updateUser(data);
        }
      } catch (error) {
        console.error('Failed to load customer profile:', error);
      }
    };
    fetchProfile();

    return () => {
      isMounted = false;
    };
  }, []);

  const activeUser = profile || authUser;
  const displayName = getDisplayName(activeUser);
  const phoneNumber = getPhoneNumber(activeUser);
  const profileAny = activeUser as any;
  const avatarId = profileAny?.avatarURL ?? profileAny?.avatarUrl ?? profileAny?.avatar ?? '';
  const avatarUrl = avatarId
    ? (String(avatarId).startsWith('http') || String(avatarId).startsWith('/')
      ? String(avatarId)
      : `${BASE_URL}/resources/download/${avatarId}?tenant-id=${TENANT_ID}`)
    : '';
  const initials = getAvatarInitials(displayName);

  const MenuItem = ({
    icon: Icon,
    title,
    subtitle,
    onClick,
    isDestructive = false,
  }: {
    icon: React.ElementType;
    title: string;
    subtitle: string;
    onClick?: () => void;
    isDestructive?: boolean;
  }) => (
    <button
      onClick={onClick}
      className={`w-full flex items-center justify-between p-4 transition-colors ${
        isDestructive ? 'hover:bg-error/5' : 'hover:bg-secondary/50'
      }`}
    >
      <div className="flex items-center gap-3">
        <div
          className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
            isDestructive ? 'bg-error/10' : 'bg-secondary'
          }`}
        >
          <Icon className={`w-5 h-5 ${isDestructive ? 'text-error' : 'text-foreground/60'}`} />
        </div>
        <div className="text-left">
          <p className={`text-sm font-semibold ${isDestructive ? 'text-error' : 'text-foreground'}`}>
            {title}
          </p>
          <p className="text-xs text-foreground/50 mt-0.5">{subtitle}</p>
        </div>
      </div>
      <ChevronRight className="w-5 h-5 text-foreground/30" />
    </button>
  );

  return (
    <div className="min-h-screen bg-background text-foreground font-sans antialiased pb-24">
      <CustomSettingsHeader
        title="Account Settings"
        subtitle="Manage your account, addresses, payments and preferences"
      />

      <div className="px-4 space-y-5">
        {/* --- Profile Card --- */}
        <button
          onClick={() => navigate('/settings/personal')}
          className="w-full bg-white rounded-2xl p-4 border border-border/50 shadow-sm flex items-center gap-4 text-left hover:bg-secondary/30 transition-colors"
        >
          <div className="w-14 h-14 rounded-full bg-secondary overflow-hidden shrink-0 border border-border/50 flex items-center justify-center">
            {avatarUrl ? (
              <ImageWithFallback
                src={avatarUrl}
                fallbackSrc="/placeholder-avatar.webp"
                alt={displayName}
                className="w-full h-full object-cover"
                containerClassName="w-full h-full rounded-full"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-primary/10 text-primary text-sm font-bold">
                {initials}
              </div>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-base font-bold text-foreground">{displayName}</h2>
            {phoneNumber ? (
              <p className="text-sm text-foreground/60 mt-0.5">{phoneNumber}</p>
            ) : (
              <p className="text-xs text-foreground/40 mt-0.5">Click to complete profile</p>
            )}
            <span className="inline-flex items-center gap-1 mt-1.5 text-[11px] font-medium text-primary bg-primary/10 px-2 py-0.5 rounded-full">
              <CheckCircle className="w-3 h-3 fill-current" /> Verified
            </span>
          </div>
          <ChevronRight className="w-5 h-5 text-foreground/30" />
        </button>

        <div>
          <h3 className="text-xs font-semibold text-foreground/50 uppercase tracking-wider mb-2 ml-1">
            Account
          </h3>
          <div className="bg-white rounded-2xl border border-border/50 shadow-sm overflow-hidden divide-y divide-border/50">
            <MenuItem
              icon={User}
              title="Personal Information"
              subtitle="View and edit your personal details"
              onClick={() => navigate('/settings/personal')}
            />
            <MenuItem
              icon={MapPin}
              title="Addresses"
              subtitle="Manage and change your delivery location"
              onClick={() => navigate('/settings/addresses')}
            />
            <MenuItem
              icon={Wallet}
              title="Payments & Wallet"
              subtitle="Manage payment methods and wallet"
              onClick={() => navigate('/settings/payments')}
            />
            <MenuItem
              icon={ShoppingBag}
              title="Orders & Activity"
              subtitle="View your order history and activity"
              onClick={() => navigate('/settings/orders')}
            />
          </div>
        </div>

        <div>
          <h3 className="text-xs font-semibold text-foreground/50 uppercase tracking-wider mb-2 ml-1">
            Preferences
          </h3>
          <div className="bg-white rounded-2xl border border-border/50 shadow-sm overflow-hidden divide-y divide-border/50">
            <MenuItem
              icon={Bell}
              title="Notifications"
              subtitle="Manage your notification preferences"
              onClick={() => navigate('/settings/notifications')}
            />
            <MenuItem
              icon={Settings}
              title="App Preferences"
              subtitle="Customize your app experience"
              onClick={() => navigate('/settings/preferences')}
            />
            <MenuItem
              icon={Shield}
              title="Privacy & Security"
              subtitle="Manage privacy and security settings"
              onClick={() => navigate('/settings/privacy')}
            />
          </div>
        </div>

        <div>
          <h3 className="text-xs font-semibold text-foreground/50 uppercase tracking-wider mb-2 ml-1">
            Support
          </h3>
          <div className="bg-white rounded-2xl border border-border/50 shadow-sm overflow-hidden divide-y divide-border/50">
            <MenuItem
              icon={HelpCircle}
              title="Help & Support"
              subtitle="Get help and support"
              onClick={() => navigate('/settings/help')}
            />
            <MenuItem
              icon={Info}
              title="About"
              subtitle="App version and legal information"
              onClick={() => navigate('/settings/about')}
            />
          </div>
        </div>

        <div className="pt-1 pb-2">
          <MenuItem
            icon={LogOut}
            title="Log Out"
            subtitle="Sign out of your account"
            isDestructive
            onClick={() => {
              try {
                logout();
              } catch {
                // ignore errors from logout
              }
              navigate('/');
            }}
          />
        </div>
      </div>

      {/* --- Bottom Navigation --- */}
      <BottomNav />
    </div>
  );
};