import { LocationDetails } from "@/lib/types";

export type UserRole = 'customer' | 'vendor' | 'rider' | 'rider-admin';

export enum UserProfileSection {
    Profile = 'profile',
    OrganizationInfo = 'organizationInfo',
    Stores = 'stores',
    VehicleInfo = 'vehicleInfo',
    FleetInfo = 'fleetInfo',
    Riders = 'riders',
    Documents = 'documents',
    Payout = 'payout',
    Location = 'location',
    OrganizationLogo = 'logo',
    Avatar = 'avatar',
}

export interface UserProfilePatchPayload {
    section: UserProfileSection;
    data: any;
}

export interface UserProfile {
  id: string;
  email: string;
  userType: UserRole;
  avatar?: string;
  fullName?: string;
  avatarUrl?: string;
  avatarURL?: string;
  token?: string;
  phoneNo?: string;
  username?: string;
  otherData?:{
    location?: LocationDetails;
  }
  [key: string]: unknown;
}

export interface AppState {
  user: UserProfile | null;
  currentRole: UserRole | null;
  isLoggedIn: boolean;
  isLoading: boolean;
}

