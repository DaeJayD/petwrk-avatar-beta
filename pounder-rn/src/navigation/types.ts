import { ThreadSortBy } from '@/types';
import { NavigatorScreenParams } from '@react-navigation/native';

export type MainNavigatorParams = {
  initialTab?: keyof MainTabParamList;
};

import type { LegalSlug } from '@/types/legal';

export type RootStackParamList = {
  Auth: NavigatorScreenParams<AuthStackParamList>;
  Main: NavigatorScreenParams<MainTabParamList> & MainNavigatorParams;
  PetsRoom: undefined;
  Legal: { document?: LegalSlug } | undefined;
};

export type AuthStackParamList = {
  Welcome: undefined;
  SignIn: undefined;
  SignUp: { referral?: string } | undefined;
  ForgotPassword: undefined;
  ResetPassword: { uid: string; token: string };
  ForumStack: NavigatorScreenParams<ForumStackParamList> | undefined;
  ThreadDetail: { threadId: number; threadTitle?: string };
  PetStack: NavigatorScreenParams<PetStackParamList> | undefined;
  EventStack: NavigatorScreenParams<EventStackParamList> | undefined;
};

export type MainTabParamList = {
  Dashboard: undefined;
  ForumStack: NavigatorScreenParams<ForumStackParamList> | undefined;
  PetStack: NavigatorScreenParams<PetStackParamList> | undefined;
  EventStack: NavigatorScreenParams<EventStackParamList> | undefined;
  BlueSky: undefined;
  PetProduct: undefined;
  Profile: {
    initialTab?: "pets" | "settings";
  } | undefined;
  Messages: {
    conversation?: string | number;
    refresh?: boolean;
  };
  Match: undefined;
  Pack: undefined;
  Onboarding: undefined;
  PublicProfile: {
    id?: string | number;
  };
  BlogStack: NavigatorScreenParams<BlogStackParamList> | undefined;
  ResourceLibraryStack: NavigatorScreenParams<ResourceLibraryStackParamList> | undefined;
  StorefrontStack: NavigatorScreenParams<StorefrontStackParamList> | undefined;
  Premium: {
    checkout?: "success" | "cancelled";
  } | undefined;
};

export type ForumStackParamList = {
  ForumHome: { newPost?: boolean } | undefined;
  ThreadDetail: { threadId: number;
    threadTitle?: string
    navParams?: NavParams;
    };
};

export type BlogStackParamList = {
  LatestBlog: undefined;
  Blogs: undefined;
  BlogDetail: {
    blogId: number;
    blogTitle?: string;
  }
}

export type ResourceLibraryStackParamList = {
  ResourceLibrary: undefined;
  ResourceLibraryDetail: { id: number; title?: string };
};

export type NavParams = {
  search?: string;
  tagNames?: string[];
  myThreads?: boolean;
  followedOnly?: boolean;
  sortBy?: ThreadSortBy;
}

export type PetStackParamList = {
  PetLeaderBoard : undefined;
  PetDetail: {
    id: string | number;
    from?: "pack";
  };
}

export type EventStackParamList = {
  EventHome: undefined;
  EventDetails: { eventId: number };
  EventAttendees: { eventId: number };
}

export type DashboardStackParamList = {
  DashboardHome: undefined;
  Match: undefined;
};

export type ProfileStackParamList = {
  ProfileHome: undefined;
  ProfileDetail: { id: string | number };
  EditProfile: undefined;
  Onboarding: undefined;
};

export type StorefrontStackParamList = {
  StorefrontHome: undefined;
  PartnerDetail: { slug: string };
};
