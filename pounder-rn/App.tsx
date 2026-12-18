import React, { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryProvider } from './src/providers/QueryProvider';
import { AuthProvider } from './src/providers/AuthProvider';
import { ActiveTabProvider } from './src/providers/ActiveTabProvider';
import { OnboardingGateProvider } from './src/components/modules/onboarding/onboarding-gate';
import RootNavigator, { navigationRef } from './src/navigation/RootNavigator';
import { useCustomFonts } from './src/theme/fonts';
import Toast from 'react-native-toast-message';
import "./global.css";
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { EXPO_PUBLIC_WEB_GOOGLE_CLIENT_ID, EXPO_PUBLIC_IOS_GOOGLE_CLIENT_ID} from '@/lib/config';
import { createDefaultChannel, requestUserPermission, useNotificationHandler } from '@/lib/fcm';
import { useStreakCelebrations } from '@/hooks/use-streak-celebrations';
import { ReferralCapture } from './src/components/referral-capture';
import { StreaksIntroDialog } from './src/components/shared/streaks-intro-dialog';
import { HalloweenContestDialog } from './src/components/shared/halloween-contest-dialog';
import { ForcedUpdateDialog } from './src/components/shared/forced-update-dialog';
import { ThemeProvider } from './src/providers/ThemeProvider';
import 'expo-system-ui';
import { NavigationContainer } from '@react-navigation/native';

function StreakCelebrations() {
  useStreakCelebrations();
  return null;
}

export default function App() {

  useCustomFonts();
  useEffect(() => {
    if (process.env.EXPO_PUBLIC_PETS_PREVIEW === '1') return;
    void createDefaultChannel();
    void requestUserPermission();
  }, []);
  useEffect(() => {
    GoogleSignin.configure({
      iosClientId: EXPO_PUBLIC_IOS_GOOGLE_CLIENT_ID,
      webClientId: EXPO_PUBLIC_WEB_GOOGLE_CLIENT_ID,
      profileImageSize: 150
    })
  },[]);

  useNotificationHandler();

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <PaperProvider>
          <QueryProvider>
            <ForcedUpdateDialog />
            <AuthProvider>
              <StreakCelebrations />
              <ActiveTabProvider>
                <StatusBar style="auto" />
                  <OnboardingGateProvider>
                    <NavigationContainer ref={navigationRef}>
                      <RootNavigator />
                    </NavigationContainer>
                    <ReferralCapture />
                    <StreaksIntroDialog />
                    <HalloweenContestDialog />
                  </OnboardingGateProvider>
                <Toast/>
              </ActiveTabProvider>
            </AuthProvider>
          </QueryProvider>
        </PaperProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
